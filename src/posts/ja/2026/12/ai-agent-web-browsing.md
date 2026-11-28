---
layout: post
lang: ja
title: AI エージェントはあなたのウェブサイトをどう読み、どう操作しているのか
description: API や MCP サーバーがなくても、AI エージェントは人間向けのウェブサイトに直接アクセスしています。URL 取得と Markdown 変換、ヘッドレスブラウザ、browser use、WebMCP まで公開ウェブ領域の 4 つの仕組みと開発者が今日からできる対策を解説します。
date: 2026-11-28
updated: 2026-11-28
organic: 0
tags:
  - AI Agents
  - Browsers
  - Web Development
  - WebMCP
---

AI エージェントは今、検索結果のリンクを要約して返すだけのチャットボットから、ユーザーの代わりに商品を比較し、条件でフィルタを絞り込み、カートに入れて予約や決済まで進める **「自律的な実行者」** へと役割を変えています。一般に、サービスを AI エージェントから利用可能にする手段としては、公開 API や CLI、あるいは MCP（Model Context Protocol）サーバーのような機械向けの専用インターフェースを整備する方法がよく語られます。そのため、「自分のサービスにはエージェント向けの API も CLI も MCP サーバーも用意していないから、まだ関係ない」と感じている開発者も多いかもしれません。しかし現実には、そうした専用インターフェースの有無にかかわらず、AI エージェントは **人間向けに作られた通常のウェブサイト** へとすでに直接アクセスし始めています。

<!-- excerpt -->

では、API や CLI ではなく「ウェブサイト」そのものが AI エージェントと向き合うとき、裏側では何が起きているのでしょうか。公開されているウェブページに対してエージェントが情報を読み取り、画面を操作するアプローチを俯瞰すると、大きく 4 つの段階へと進化しています。本記事では、認証（ログイン）の手前にある「公開ウェブ領域」に焦点を当て、これら 4 つの仕組みと技術的な限界、そしてサービス開発者がウェブサイト側で今日から実践できる対応策を解説します。

| アプローチ                    | 主な仕組み                                           | 得意なこと                       | 主な課題・制約                   |
| :----------------------- | :---------------------------------------------- | :-------------------------- | :------------------------ |
| **URL の直接取得と Markdown 変換**  | `robots.txt` を参照しつつ HTTP `GET` で HTML や Markdown を取得 | 記事・ドキュメントの高速・低コストな読み取り      | クライアントサイド JS の描画や UI 操作は不可    |
| **ヘッドレスブラウザとエッジ識別**      | ブラウザエンジンで DOM 描画＋エッジでの署名検証・課金                     | SPA の読み取り、正規ボットの識別やマイクロペイメント | ブラウザ起動コスト、サイト側のポリシー設計が必要  |
| **browser use（UI の自律操作）** | 画面・DOM 観察とクリック・入力の推論ループ                          | API がない既存サイトでの検索・フォーム入力・遷移   | 遅延が大きく、UI 変更に脆く、トークン消費が膨大  |
| **WebMCP（構造化ツール公開）**     | `document.modelContext` でページの機能をツール公開           | 高速・省トークンで壊れにくい確定的な操作        | サイトまたはプラットフォーム側でのツール定義が必要 |

## 単純な URL ダウンロードと Markdown 変換

現在もっとも軽量で幅広く使われているのが、検索連携や RAG（検索拡張生成）、コーディングエージェントの調査機能などが `fetch` やクローラー（`GPTBot` や `ClaudeBot` など）を通じて対象の URL へ直接 HTTP `GET` リクエストを送り、返ってきたレスポンスから本文を抽出するアプローチです。行儀のよいクローラーやエージェントは、まず [RFC 9309](https://www.rfc-editor.org/rfc/rfc9309.html) で標準化された `/robots.txt` を確認してアクセス可否を判断します。近年では単なるクロール許可・拒否だけでなく、「検索インデックス登録（`search`）」「RAG やエージェントによるリアルタイム参照（`ai-input`）」「モデル学習（`ai-train`）」のように利用目的ごとの許諾を `robots.txt` 内で表明する [Content Signals](https://contentsignals.org/) のような拡張も使われ始めています。

ただ、アクセスが許可されていても、人間がブラウザで見ることを前提に組まれた HTML にはレイアウト用の膨大な `<div>` タグやナビゲーションメニュー、広告、インラインスクリプトが含まれています。これらをそのまま LLM のコンテキストウィンドウへ流し込むと、本質的な情報とは無関係なマークアップだけで大量のトークンを消費してしまいます。

この構造的な無駄を省くために広がっているのが、同じ URL に対してリクエストヘッダーで返却形式を出し分ける HTTP の仕組み（[コンテンツネゴシエーション](https://developer.mozilla.org/ja/docs/Web/HTTP/Guides/Content_negotiation)）を活用した Markdown 配信です。たとえば Cloudflare の [Markdown for Agents](https://blog.cloudflare.com/markdown-for-agents/) では、エージェントがリクエストヘッダーに `Accept: text/markdown` を付与してアクセスすると、エッジ側で HTML をクリーンな Markdown へと自動変換して返却し、記事あたりのトークン消費量を約 80% 削減できます。[実装検証記事](https://unvalley.me/ja/blog/1793627906) でも報告されている通り、Claude Code などの CLI エージェントはすでにデフォルトで `Accept: text/markdown` ヘッダーを送信してアクセスするようになっています。そのため、オリジンや CDN で同じ URL から HTML と Markdown を出し分ける場合は、人間のブラウザに誤って Markdown がキャッシュ配信されないよう `Vary: Accept` レスポンスヘッダーを正しく設定しておくことが実務上の重要なポイントになります。

もっとも、この方式はあくまで静的な HTTP レスポンスを取得するだけなので、クライアントサイド JavaScript を実行できません。SPA（シングルページアプリケーション）で動的に描画されるコンテンツの読み取りや、検索条件の入力・ボタンクリックといったインタラクティブな操作には対応できないという明確な限界があります。

## ヘッドレスブラウザによるレンダリングとエッジでの識別

クライアントサイド JavaScript で描画されるモダンなウェブアプリケーションを読み取るために使われるのが、実際にブラウザエンジンを起動してページをレンダリングし、構築された DOM やテキストを取り出す第 2 のアプローチです。

従来この領域では [Playwright](https://playwright.dev/) や [Puppeteer](https://pptr.dev/) で汎用的な Chromium インスタンスを動かす構成が定番でしたが、エージェントが大量のページを並行して開くにはメモリや起動時間のオーバーヘッドが大きすぎました。そこで近年は、OS やコンテナを丸ごと起動する代わりに 1 つの JavaScript エンジン内で軽量かつ独立した実行サンドボックスをミリ秒単位で立ち上げる Cloudflare Workers の [V8 Isolate](https://developers.cloudflare.com/workers/reference/how-workers-works/) 上で動作し、起動時間を省くためにあらかじめ待機させておく常駐 Chromium インスタンス（ウォームプール）と比べてメモリ消費を約 4.7〜7 分の 1 に抑える軽量・使い捨て（ephemeral）ブラウザの [Kitesurf](https://blog.cloudflare.com/kitesurf/) のように、AI エージェントの実行特性へ特化したブラウザランタイムが登場しています。

同時に、リクエストを受け止めるサイトの玄関口（CDN・エッジ）でも新しい模索が始まっています。これまでのボット対策は `User-Agent` 文字列や IP アドレス帯をもとに「人間か、遮断すべきボットか」を二択で判定する仕組みが中心でしたが、それでは悪質な無断スクレイパーと、ユーザーの指示で動く正当な AI エージェントを区別できません。そこでエッジ層では、「一律ブロック」から **「暗号学的な身元検証・従量課金・プライバシー保護型のレート制限」** へと踏み出す試みが提案されています。

たとえば、[RFC 9421（HTTP Message Signatures）](https://www.rfc-editor.org/rfc/rfc9421.html) を用いて HTTP リクエストに暗号署名を付与し、どのエージェント事業者の通信かをエッジで検証できるようにする [Web Bot Auth](https://developers.cloudflare.com/bots/reference/bot-verification/web-bot-auth/) は、Cloudflare や一部の AI・EC プラットフォームによる先行実験と並行して、[IETF の webbotauth ワーキンググループ](https://datatracker.ietf.org/wg/webbotauth/about/) で標準プロトコル（[draft-ietf-webbotauth-httpsig-protocol](https://datatracker.ietf.org/doc/draft-ietf-webbotauth-httpsig-protocol/)）の策定が進められている段階にあります。また、パブリッシャーがコンテンツや API の取得ごとにエージェントへ少額決済（マイクロペイメント）を要求できるよう、`HTTP 402 Payment Required` ステータスコードとステーブルコイン（USDC など）等による自動決済を組み合わせた [x402 プロトコル](https://www.x402.org/) も Linux Foundation 傘下の x402 Foundation や Cloudflare・Stripe らによって推進されており、[Agentic Internet](https://blog.cloudflare.com/the-agentic-internet/) と呼ばれる新しい経済圏を作ろうとする試みが始まっています。

ただし、[Web Bot Auth](https://developers.cloudflare.com/bots/reference/bot-verification/web-bot-auth/) のように「どの事業者のエージェントか」を署名で名乗らせる仕組みだけに頼りすぎると、大手サイトが商業提携を結んだ一握りの巨大 AI 事業者だけを許可リスト（allowlist）に入れて新興エージェントを締め出す閉鎖的なゲートキーパー化を招きかねません。なお Web Bot Auth 自体は個人ユーザーの ID を含めず事業者単位の鍵で署名する設計ですが、小規模な開発者や個人が自前のエージェントを動かす場合にはその署名鍵自体が実質的な個体識別子になってしまい、サイト横断での行動追跡や特定ツールの選別ブロックにつながる懸念も指摘されています。こうした閉鎖性や追跡リスクへの対策として提案されているのが、Cloudflare らの [MOLE（Moderation of unLinkable Endorsements）](https://blog.cloudflare.com/vole-mole/)（IETF の [アーキテクチャドラフト](https://datatracker.ietf.org/doc/draft-jms-mole-architecture/) および [プロトコルドラフト](https://datatracker.ietf.org/doc/draft-jms-mole-protocols/)、[Trusted Agent Delegation](https://blog.cloudflare.com/trusted-agent-delegation/) での整理も参照）や [Anonymous Bot Authentication](https://datatracker.ietf.org/doc/draft-rescorla-anonymous-webbotauth/) の提案です。これらはゼロ知識証明や匿名トークンを用いることで、クライアントや発行元の身元をサイト側に一切明かさない（リクエスト同士を紐付けさせない）まま、「信頼された経路から発行されたレート制限付きトークンであること」だけを暗号学的に証明し、オープンなウェブの匿名性を保ちつつ悪用を抑止することを目指しています。

## ブラウザを自律操作する browser use と構造的な壁

「ページを読む」段階から一歩進み、「日付を選んで検索ボタンを押し、フィルタを切り替え、フォームに入力して手続きを完了する」という操作そのものを自動化した第 3 の段階が、一般に **browser use** （ブラウザの自律操作）と呼ばれる領域です。

ここで言葉の整理をしておくと、「browser use」（あるいは Anthropic が広めた「computer use」）という言葉は、AI エージェントが画面やブラウザ UI を自律的に操作する技術カテゴリー全般を指す一般用語として使われる一方で、その代表的なオープンソース Python フレームワーク自体の名前も [browser-use](https://github.com/browser-use/browser-use) であるため、文脈によって両方の意味で登場します。実際の開発現場では、`browser-use` や Browserbase の [Stagehand](https://github.com/browserbase/stagehand) のようなオープンソース SDK のほか、OpenAI の [ChatGPT Agent](https://openai.com/index/introducing-chatgpt-agent/) や Anthropic の [Computer Use](https://www.anthropic.com/news/3-5-models-and-computer-use)（[開発背景の解説](https://www.anthropic.com/news/developing-computer-use)）といった商用エージェントが、この自律操作ループを実装しています。

仕組みの基本はシンプルです。エージェントは [Playwright](https://playwright.dev/) 等で制御するブラウザ上で、現在の画面状態（スクリーンショット画像による視覚認識や、DOM・アクセシビリティツリーから抽出したインタラクティブ要素のインデックス一覧）を取得し、LLM が「次にどの要素をクリックし、何を入力すべきか」を推論してアクションを実行し、変化した画面を再び観察するというループを繰り返します。サービス側に専用 API や CLI が一切なくても、人間が操作できる画面さえあれば理論上どんな手続きでも代行できるのが最大の強みです。

しかし、この「人間向けの見た目を外側から手探りで操作する」アプローチには、実運用で無視できない 3 つの壁があります。1 アクションごとに巨大な DOM ツリーや高解像度スクリーンショットを LLM へ送って推論を回すため応答が極端に遅くなること、トークン消費量と推論コストが跳ね上がること、そしてサイト側の些細なデザイン変更やポップアップ表示ひとつで操作が破綻しやすいことです。実際、[Stripe が公開した決済画面でのベンチマーク検証](https://stripe.dev/blog/how-stripe-is-designing-checkout-for-ai-agents) によると、従来の DOM・視覚操作ベースのエージェントは、たった 1 回のチェックアウトを完了するまでに平均で **約 180 万トークン、約 39 回のツール呼び出し、2 分半以上の処理時間** を費やしていました。

## WebMCP による構造化ツール呼び出し

エージェントが画面のピクセルや複雑な DOM から「たぶんこれが検索ボタンだろう」と推測する非効率さを、ブラウザ標準の JavaScript API によって根本から解消しようとする第 4 のアプローチが [WebMCP](https://developer.chrome.com/docs/ai/webmcp)（[初期提案ブログ](https://developer.chrome.com/blog/webmcp-epp)、[W3C 仕様リポジトリ](https://github.com/webmachinelearning/webmcp)）です。バックエンドに別途リモート MCP サーバーや外部 API を新設するのではなく、ブラウザで開かれている **ウェブページ自身がフロントエンドの JavaScript を通じて「このページで実行できる構造化ツール」をエージェントへ直接差し出す** のが特徴です。

開発者は **命令型 API（Imperative API）** である `document.modelContext.registerTool()` を使い、ツール名、自然言語の説明、JSON Schema による引数定義、そして実行時の JavaScript コールバック関数を登録します（初期プレビューでは `navigator.modelContext` が使われていましたが、ページ遷移時に古いページのツールが残留するのを防ぐため、`Document` 単位の `document.modelContext` へと移行しました）。

```js
if ('modelContext' in document) {
  document.modelContext.registerTool({
    name: 'search_products',
    description: 'キーワードと上限価格を指定して商品を検索します',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string' },
        maxPrice: { type: 'number' },
      },
      required: ['query'],
    },
    async execute({ query, maxPrice }) {
      const results = await runCatalogSearch(query, maxPrice);
      return { content: [{ type: 'text', text: JSON.stringify(results) }] };
    },
  });
}
```

このように機能検出（`'modelContext' in document`）と組み合わせることで、未対応ブラウザに影響を与えることなくプログレッシブ・エンハンスメントとして安全に導入できます。

{% Aside %}

既存の HTML `<form>` 要素に `toolname` や `tooldescription` 属性を付与して自動的にツール化する **宣言型 API（Declarative API）** も Chrome の Origin Trial で実験可能ですが、W3C 仕様上は [PR #338](https://github.com/webmachinelearning/webmcp/pull/338) によっていったん Explainer（説明文書）へと切り出され、まずは命令型 API の標準化と出荷を優先する方針が採られています。

{% endAside %}

対応環境も広がり始めています。Chrome（M146 での Dev Trial に続き、[M149 から Origin Trial を開始](https://developer.chrome.com/blog/ai-webmcp-origin-trial)）や Edge、Firefox での [試験実装](https://bugzilla.mozilla.org/show_bug.cgi?id=2018306) に加え、[ChatGPT デスクトップアプリの内蔵ブラウザ（Site tools）](https://learn.chatgpt.com/docs/webmcp)（現時点ではトップレベルの JavaScript によるツール登録のみに対応し、宣言型 `<form>` や `<iframe>` は未対応）や Cloudflare の [Kitesurf](https://blog.cloudflare.com/kitesurf/) でもサポートが始まりました。

実サービスでの導入効果も劇的です。[Stripe](https://stripe.dev/blog/how-stripe-is-designing-checkout-for-ai-agents) は決済セッションの進行状態に応じて公開ツールを動的に切り替える Progressive Tool Disclosure を Checkout UI 群へ組み込み、加盟店側のコード改修なしで前述のチェックアウト検証における **トークン消費量を 42% 削減、処理時間を 39% 短縮、ツール呼び出し回数を 38% 削減** しました。さらに [Shopify の Fall '26 Edition](https://www.shopify.com/news/fall-26-edition-developer) による全ストアフロント・チェックアウトでの標準対応や、[Cloudflare と Commerce.com](https://blog.cloudflare.com/webmcp-commerce/) による約 10 万店舗へのエッジブリッジ展開など、プラットフォーム側から一斉に WebMCP を有効化する動きが加速しています。

## ウェブ開発者が今日からできる準備

これら 4 つの進化を踏まえると、エージェント向けの専用 API や MCP サーバーを一から立ち上げなくても、普段のフロントエンド開発や配信設定の延長線上で今日から着手できる現実的な対策が見えてきます。

### セマンティックな HTML とアクセシビリティの徹底

WebMCP に未対応のページやエージェントに対して最も確実な土台となるのが、標準的でセマンティックな HTML です。`<label>` と入力コントロールの正しい関連付け、意図が明確な `<button>` 文言、ネイティブな `<form>` 構造の維持、そしてレイアウトシフト（CLS）の抑制は、多くの browser use エージェントが内部で参照しているアクセシビリティツリーの品質をそのまま引き上げます。一方で、 **「AI エージェントへの指示を `aria-label` にこっそり詰め込む」といったアンチパターンは絶対に避けてください** 。スクリーンリーダーを利用する人間のユーザー体験を損なうだけでなく、プロンプトインジェクションと誤認されてエージェント側の安全機構にブロックされる原因にもなります。

### Agent Ready 監査と WebMCP の段階的な導入

自分のウェブサイトが AI エージェントからどう見えているかを点検するには、[Agent Ready 開発者ツールキット](https://developer.chrome.com/blog/agent-ready-toolkit) で提供されている Lighthouse（Chrome M150 以降）の `Agentic browsing` カテゴリや、Cloudflare の [isitagentready.com](https://isitagentready.com/)、Vercel の [is-agentic.com](https://is-agentic.com/) といった公開診断ツールが役立ちます。クローラーのアクセス可否やセマンティック構造から WebMCP の JSON Schema 定義までを客観的に点検できるため、まずは商品検索、在庫・空室照会、フィルタリングといった呼び出し頻度の高い導線から `document.modelContext.registerTool()` を段階的に公開していくと、スクレイピング起因のエラーや高コスト体質を効率よく改善できます。

### `robots.txt` とボット対策・配信設計の再点検

WAF や CDN の設定で「自動化されたアクセスをすべて一律で弾く」だけの運用や、古い `robots.txt` 設定を放置したままの運用を続けていると、ユーザーが自分の代わりに送り出した正当なエージェントまで締め出してしまいます。自サービスのポリシーに照らして `robots.txt`（および必要に応じた [Content Signals](https://contentsignals.org/) での学習・リアルタイム参照の意思表示）を見直し、記事やドキュメント主体のページであれば `Accept: text/markdown` への対応とキャッシュ事故を防ぐ `Vary: Accept` ヘッダーの設定、さらには [Web Bot Auth](https://developers.cloudflare.com/bots/reference/bot-verification/web-bot-auth/) のような署名検証とオープンなアクセス性のバランスを整理してみてください。

## まとめ

AI エージェントに対してサービスを開く手段は、API や CLI、リモート MCP サーバーだけではありません。ウェブサイトそのものにおけるエージェント対応も、単純な HTML 取得と Markdown 配信、軽量ヘッドレスブラウザとエッジでの識別、画面を自律操作する browser use、そしてページ自身が確定的なツールを公開する [WebMCP](https://developer.chrome.com/docs/ai/webmcp) へと急速に進化しています。セマンティックな HTML や `robots.txt` を整え、主要な導線から段階的に構造化ツールを公開していくことは、人間のユーザーにとっても AI エージェントにとっても使いやすいウェブサービスを作る最も確実な一歩になります。

ただし、ここまでに見てきたアプローチには 1 つ大きな前提があります。WebMCP が既存のブラウザセッションを引き継いで動けるのは **「そのブラウザがすでにログイン済みである場合」** に限られるという点です。もしユーザーが「まだログインしていない旅行サービスで、貯まったマイルを使って予約して」「EC サイトの購入履歴から返品手続きをして」と頼んだとき、AI エージェントはいったいどうやってあなたのウェブサイトへ安全にログインしているのでしょうか？　次回（第 2 回）は、ChatGPT・Claude・Meta Muse・1Password・主要ブラウザが実装している「LLM にパスワードを見せないログイン手法」の最前線と、サーバー側から見た構造的な課題に踏み込みます。

最新情報や実装ガイドについては、[Chrome for Developers ブログ](https://developer.chrome.com/blog) および [WebMCP ドキュメント](https://developer.chrome.com/docs/ai/webmcp) もあわせて参照してください。

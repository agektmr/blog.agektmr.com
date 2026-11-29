---
layout: post
lang: ja
title: AI エージェントはあなたのウェブサイトをどう読み、どう操作しているのか
description: API や MCP サーバーがなくても、AI エージェントは人間向けのウェブサイトに直接アクセスしています。URL 取得と Markdown 変換、ヘッドレスブラウザ、browser use、WebMCP まで公開ウェブ領域の 4 つの仕組みと開発者が今日からできる対策を解説します。
date: 2026-11-30
organic: 50
image:
  feature: /2026/ai-agent-web-browsing-featured.jpg
tags:
  - AI Agents
  - Browsers
  - Web Development
  - WebMCP
---

AI エージェントは今、検索結果のリンクを要約して返すだけのチャットボットから、ユーザーの代わりに商品を比較し、条件でフィルタを絞り込み、カートに入れて予約や決済まで進める自律的な実行者へと役割を変えています。技術的な視点では、サービスを AI エージェントから利用可能にする手段として、公開 API や CLI、あるいは [MCP（Model Context Protocol）](https://modelcontextprotocol.io) サーバーのような機械向けの専用インターフェースを整備する方法がよく語られます。そのため、「自分のサービスにはエージェント向けの API も CLI も MCP サーバーも用意していないから、まだ関係ない」と感じている開発者もいらっしゃるかもしれません。しかし現実には、そうした専用インターフェースの有無にかかわらず、AI エージェントは人間向けに作られた通常のウェブサイトへとすでに直接アクセスし始めています。

では、API や CLI ではなくウェブサイトそのものが AI エージェントと向き合うとき、裏側では何が起きているのでしょうか。公開されているウェブページに対してエージェントが情報を読み取り、画面を操作する際、理解しておきたいいくつかの仕組みがあります。

<!-- excerpt -->

- **URL の直接取得と Markdown 変換**：HTTP `GET` で HTML や Markdown を直接取得します。記事やドキュメントを低コストに読み取れる一方で、JavaScript による動的描画や UI 操作には対応できません。
- **ヘッドレスブラウザによる動的描画の読み取り**：ブラウザエンジンで DOM を描画し、SPA のような動的ページのテキストや構造を取得します。JavaScript 描画に対応できる反面、ブラウザを動かすためのメモリや CPU の負担が大きくなります。
- **browser use**：画面や DOM を観察しながら、クリックや入力の推論ループを回して UI を操作します。API がない既存サイトでも手続きを代行できるものの、応答遅延やトークン消費の大きさ、UI 変更への脆さという課題を抱えています。
- **WebMCP**：`document.modelContext` を通じてページ自身が機能をツールとして公開します。どのツールを使うかの判断は LLM に委ねつつも、実行そのものを関数呼び出しとして扱うことで高速・省トークンな操作を実現できますが、サイトやプラットフォーム側でのツール定義が必要になります。

本記事では、認証の手前にある公開ウェブ領域に焦点を当て、これら 4 つの仕組みと技術的な限界、それらを受け止めるエッジ側での識別や課金の動き、そしてサービス開発者がウェブサイト側で今日から実践できる対応策を考えていきます。

## 単純な URL ダウンロードと Markdown 変換

現在もっとも軽量で基本的な仕組みが、検索連携や [RAG](https://ja.wikipedia.org/wiki/Retrieval-Augmented_Generation)、コーディングエージェントの調査機能などが `fetch` などの HTTP クライアントを通じて対象の URL へ直接 HTTP `GET` リクエストを送り、返ってきたレスポンスから本文を抽出するアプローチです。なお、検索インデックスやモデル学習用のクローラー（Googlebot や GPTBot など）は `robots.txt`（[RFC 9309](https://www.rfc-editor.org/rfc/rfc9309.html)）に従う一方で、ユーザーの個別の指示を受けて動くフェッチャー（user-triggered fetchers）は従わない場合もあるため、`robots.txt` の設定だけでエージェントがページへ到達するかどうかが決まるわけではありません。

ただ、HTTP レスポンスを取得できても、人間がブラウザで見ることを前提に組まれた HTML にはレイアウト用の膨大な `<div>` タグやナビゲーションメニュー、広告、インラインスクリプトが含まれています。これらをそのまま LLM のコンテキストウィンドウへ流し込むと、本質的な情報とは無関係なマークアップだけで大量のトークンを消費してしまいます。

この構造的な無駄を省くために広がっているのが、同じ URL に対してリクエストヘッダーで返却形式を出し分ける Markdown 配信です。たとえば Cloudflare の [Markdown for Agents](https://blog.cloudflare.com/markdown-for-agents/) では、エージェントがリクエストヘッダーに `Accept: text/markdown` を付与してアクセスすると、エッジ側で HTML をクリーンな Markdown へと自動変換して返却し、同社のブログ記事を例に挙げると HTML の 16,180 トークンから Markdown の 3,150 トークンへと約 80% 削減できたと報告しています。オリジンや CDN で同じ URL から HTML と Markdown を出し分ける場合は、人間のブラウザに誤って Markdown がキャッシュ配信されないよう `Vary: Accept` レスポンスヘッダーを正しく設定しておくことが実務上の重要なポイントになります。

> ただし、現時点で `Accept: text/markdown` ヘッダーを送信するクローラーやエージェントは Claude Code や OpenCode など一部に限られており、多くのクローラーやフェッチャーは引き続き通常の HTML（`text/html` や `*/*`）を要求します。Markdown 配信は対応エージェント向けの有効な最適化手段である一方、通常の HTML 側の構造や読みやすさも引き続き重要になります。

もっとも、この方式はあくまで静的な HTTP レスポンスを取得するだけなので、クライアントサイド JavaScript を実行できません。SPA で動的に描画されるコンテンツの読み取りや、検索条件の入力・ボタンクリックといったインタラクティブな操作には対応できないという明確な限界があります。

## ヘッドレスブラウザによる動的描画の読み取り

SPA などのクライアントサイド JavaScript で描画されるモダンなウェブアプリケーションを読み取るために使われるのが、実際にブラウザエンジンを起動してページをレンダリングし、構築された DOM やテキストを取り出すアプローチです。

従来この領域では [Playwright](https://playwright.dev/) や [Puppeteer](https://pptr.dev/) で汎用的な Chromium インスタンスを動かす構成が定番でしたが、エージェントが大量のページを並行して開くと、1 インスタンスあたりのメモリや CPU の消費が大きな負担になります。そこで近年は、Cloudflare の [Kitesurf](https://blog.cloudflare.com/kitesurf/) のように、速さではなく、並列で大量に動かすときのメモリと CPU の効率に特化したブラウザも登場しています。Kitesurf は OS やコンテナを丸ごと起動する代わりに、1 つの JavaScript エンジン内に軽量で独立した実行環境を立ち上げる Cloudflare Workers の [V8 Isolate](https://developers.cloudflare.com/workers/reference/how-workers-works/) 上で動く使い捨て（ephemeral）のブラウザです。あらかじめ起動して待機させておく（ウォームプール）Chromium と比べると、1 ページあたりの処理時間は 2 倍弱かかる一方で、メモリ消費を約 4.7〜7 分の 1、CPU 使用量を約 3〜4 分の 1 に抑えられるとされています。ただし、Chromium の完全な互換環境ではなく、用途や対応サイトに応じた使い分けが前提になります。

## ブラウザを自律操作する browser use と構造的な壁

情報を読むだけでなく、「日付を選んで検索ボタンを押し、フィルタを切り替え、フォームに入力して手続きを完了する」といった操作そのものを自律的に行うアプローチが、一般に browser use（ブラウザの自律操作）と呼ばれる領域です。

ここで言葉の整理をしておくと、"browser use"（あるいは Anthropic が広めた "computer use"）という言葉は、AI エージェントが画面やブラウザ UI を自律的に操作する技術カテゴリー全般を指す一般用語として使われる一方で、その代表的なオープンソース Python フレームワーク自体の名前も [browser-use](https://github.com/browser-use/browser-use) であるため、文脈によって両方の意味で登場します。実際の開発現場では、`browser-use` や Browserbase の [Stagehand](https://github.com/browserbase/stagehand) のようなオープンソース SDK のほか、OpenAI の [ChatGPT Agent](https://openai.com/index/introducing-chatgpt-agent/) や Anthropic の [Claude in Chrome](https://support.claude.com/en/articles/12012173-get-started-with-claude-in-chrome) といった商用エージェントが、この自律操作ループを実装しています。

仕組みの基本はシンプルです。エージェントはクラウド上の仮想ブラウザや、ChatGPT・Claude などのデスクトップアプリ内蔵ブラウザ、あるいはユーザーの普段使いのブラウザ（[Playwright](https://playwright.dev/) やブラウザ拡張経由を含む）上で、現在の画面状態（スクリーンショット画像による視覚認識や、DOM・アクセシビリティツリーから抽出したインタラクティブ要素のインデックス一覧）を取得します。そのうえで LLM が「次にどの要素をクリックし、何を入力すべきか」を推論してアクションを実行し、変化した画面を再び観察するというループを繰り返します。サービス側に専用 API や CLI が一切なくても、人間が操作できる画面さえあれば理論上どんな手続きでも代行できるのが最大の強みです（なお、クラウドと手元の内蔵ブラウザのどちらで動かすかは認証や Cookie の扱い方に直結するため、各社の具体的な構成は別の記事で解説します）。

しかし、この人間向けの見た目を外側から手探りで操作するアプローチには、実運用で無視できない 3 つの壁があります。1 アクションごとに巨大な DOM ツリーや高解像度スクリーンショットを LLM へ送って推論を回すため応答が極端に遅くなること、トークン消費量と推論コストが跳ね上がること、そしてサイト側の些細なデザイン変更やポップアップ表示ひとつで操作が破綻しやすいことです。実際、[Stripe が公開したテスト用ストアでのベンチマーク検証](https://stripe.dev/blog/how-stripe-is-designing-checkout-for-ai-agents)（6 モデル・計 60 試行の自社計測）によると、WebMCP を使わない通常のブラウザ操作では、たった 1 回のチェックアウトを完了するまでに平均で約 180 万トークン、約 39 回のツール呼び出し、2 分半以上の処理時間を費やしていました。

## WebMCP による構造化ツール呼び出し

エージェントが画面のピクセルや複雑な DOM から「たぶんこれが検索ボタンだろう」と推測する非効率さを、ブラウザ標準の JavaScript API によって大きく減らそうとするのが [WebMCP](https://developer.chrome.com/docs/ai/webmcp) です。バックエンドに別途リモート MCP サーバーや外部 API を新設するのではなく、ブラウザで開かれているウェブページ自身がフロントエンドの JavaScript を通じてこのページで実行できる構造化ツールをエージェントへ直接差し出すのが特徴です。

開発者は命令型 API（Imperative API）である `document.modelContext.registerTool()` を使い、ツール名、自然言語の説明、JSON Schema による引数定義、そして実行時の JavaScript コールバック関数を登録します。

```js
if ('modelContext' in document) {
  await document.modelContext.registerTool({
    name: 'search_products',
    description: 'Search products by keyword and maximum price',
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
      return JSON.stringify(results);
    },
  });
}
```

このように機能検出（`'modelContext' in document`）と組み合わせることで、未対応ブラウザに影響を与えることなくプログレッシブ・エンハンスメントとして安全に導入できます。

> 既存の HTML `<form>` 要素に `toolname` や `tooldescription` 属性を付与して自動的にツール化する宣言型 API（Declarative API）も Chrome のオリジントライアルで実験可能で、後述の Stripe の検証などでも併用されていますが、W3C 仕様上は [PR #338](https://github.com/webmachinelearning/webmcp/pull/338) によっていったん Explainer へと切り出され、まずは命令型 API の標準化と機能の提供を優先する方針が採られています。

対応環境も広がり始めています。Chrome（[149 からオリジントライアルを開始](https://developer.chrome.com/blog/ai-webmcp-origin-trial)）や Edge、Firefox での [試験実装](https://bugzilla.mozilla.org/show_bug.cgi?id=2018306) に加え、[ChatGPT デスクトップアプリの内蔵ブラウザ（Site tools）](https://learn.chatgpt.com/docs/webmcp) や Cloudflare の [Kitesurf](https://blog.cloudflare.com/kitesurf/) でもサポートが始まりました。

実サービスへの実装や初期の検証結果も出始めています。[Stripe](https://stripe.dev/blog/how-stripe-is-designing-checkout-for-ai-agents) は決済セッションの進行状態に応じて、いま実行可能なツールだけを段階的に公開する仕組み（Progressive tool disclosure）を軸に Checkout UI 群を WebMCP へ対応させ、加盟店側のコード改修なしで、テスト用ストアでの検証（6 モデル・計 60 試行の自社計測）において、WebMCP を使わない通常のブラウザ操作と比べトークン消費量を 42% 削減、処理時間を 39% 短縮、ツール呼び出し回数を 38% 削減しました。さらに [Shopify の Fall '26 Edition](https://www.shopify.com/news/fall-26-edition-developer) による全ストアフロント・チェックアウトでの標準対応や、[Cloudflare と Commerce.com](https://blog.cloudflare.com/webmcp-commerce/) による約 10 万店舗へのエッジブリッジ展開など、プラットフォーム側から一斉に WebMCP を有効化する動きが加速しています。

## エッジで進むボット識別と課金の仕組み

ここまで見てきたようなエージェントからの多様なアクセスを受け止めるサイトの玄関口（CDN・エッジ）でも、新しい模索が始まっています。これまでのボット対策は `User-Agent` 文字列や IP アドレス帯をもとに人間か遮断すべきボットかを二択で判定する仕組みが中心でしたが、それでは悪質な無断スクレイパーと、ユーザーの指示で動く正当な AI エージェントを区別できません。そこで近年は、ボットを一律にブロックするのではなく、エージェントの身元を確認したり、利用に応じた課金やアクセス制限を行ったりする新しい仕組みが提案されています。

たとえば、[RFC 9421（HTTP Message Signatures）](https://www.rfc-editor.org/rfc/rfc9421.html) を用いて HTTP リクエストに暗号署名を付与し、どのエージェント事業者の通信かをエッジで検証できるようにする [Web Bot Auth](https://developers.cloudflare.com/bots/reference/bot-verification/web-bot-auth/) は、Cloudflare や Shopify などでの先行導入と並行して、[IETF](https://datatracker.ietf.org/wg/webbotauth/about/) で[標準化](https://datatracker.ietf.org/doc/draft-ietf-webbotauth-httpsig-protocol/)が進められています。また、パブリッシャーがコンテンツや API の取得ごとにエージェントへ少額決済を要求（[Monetization Gateway](https://blog.cloudflare.com/monetization-gateway/)）できるよう、`HTTP 402 Payment Required` ステータスコードとステーブルコイン等による自動決済（[Cloudflare Wallet](https://blog.cloudflare.com/wallets/)）を組み合わせた [x402 プロトコル](https://www.x402.org/) も Linux Foundation 傘下の [x402 Foundation](https://www.linuxfoundation.org/press/linux-foundation-announces-operational-launch-of-x402-foundation-to-standardize-internet-native-payments-for-ai-agents-and-applications) を中心に推進されており、[Agentic Internet](https://blog.cloudflare.com/the-agentic-internet/) と呼ばれる新しい経済圏を作ろうとする試みが始まっています。

ただし、[Web Bot Auth](https://developers.cloudflare.com/bots/reference/bot-verification/web-bot-auth/) のようにどの事業者のボットかを署名で名乗らせる仕組みだけに頼ると、大手サイトが一部の提携事業者だけを許可し、新興エージェントや価格比較ツールなどを選別ブロックする閉鎖的なゲートキーパー化を招く懸念も指摘されています。こうした課題に対し、CAPTCHA に代わる匿名レート制限の汎用基盤として検討されている [MoLE（Moderation of unLinkable Endorsements）](https://blog.cloudflare.com/vole-mole/) をボット認証に応用した [Anonymous Bot Authentication](https://datatracker.ietf.org/doc/draft-rescorla-anonymous-webbotauth/) のような提案も進んでいます。これはボットや発行元の身元をサイト側へ明かさずに、信頼された経路から発行されたレート制限付きトークンであることだけをゼロ知識証明などで示すことで、オープンなウェブの匿名性を保ちつつ悪用を抑止しようとするアプローチです。

## ウェブ開発者が今日からできる準備

これら 4 つの仕組みとエッジ側の動きを踏まえると、エージェント向けの専用 API や MCP サーバーを一から立ち上げなくても、普段のフロントエンド開発や配信設定の延長線上で今日から着手できる現実的な対策が見えてきます。

### ボット対策と配信設計の再点検

冒頭で触れた通り、`robots.txt` は主に検索やモデル学習用のクローラーを制御する仕組みであり、ユーザーの個別の指示で動くフェッチャーまで一様に止められるわけではありません。だからといって WAF や CDN の設定で自動化されたアクセスをすべて一律で弾くだけの運用を続けていると、ユーザーが自分の代わりに送り出した正当なエージェントまで締め出してしまいます。記事やドキュメント主体のページであれば `Accept: text/markdown` への対応とキャッシュ事故を防ぐ `Vary: Accept` ヘッダーの設定を検討し、さらには [Web Bot Auth](https://developers.cloudflare.com/bots/reference/bot-verification/web-bot-auth/) のような署名検証とオープンなアクセス性のバランスを整理してみてください。

### セマンティックな HTML とアクセシビリティの徹底

WebMCP に未対応のページやエージェントに対して最も確実な土台となるのが、標準的でセマンティックな HTML です。`<label>` と入力コントロールの正しい関連付け、意図が明確な `<button>` 文言、ネイティブな `<form>` 構造の維持は、多くの browser use エージェントが内部で参照しているアクセシビリティツリーの品質をそのまま引き上げます。あわせて、レイアウトシフト（CLS）を抑えて画面要素の位置を安定させておくことは、スクリーンショットの座標をもとにクリック位置を決めるビジョン系エージェントの誤操作を防ぐうえでも重要です。

### "Agent Ready" なサイトづくりと WebMCP の段階的な導入

自分のウェブサイトが AI エージェントからどう見えているかを点検するには、[Agent Ready 開発者ツールキット](https://developer.chrome.com/blog/agent-ready-toolkit) で提供されている [DevTools の Lighthouse](https://developer.chrome.com/docs/devtools/lighthouse)（Chrome 150 以降）の `Agentic browsing` カテゴリや、Cloudflare の [isitagentready.com](https://isitagentready.com/)、Vercel の [is-agentic.com](https://is-agentic.com/) といった公開診断ツールが役立ちます。ただし、現時点で各陣営が完全に共通した基準を共有しているわけではなく、ツールによって重視する観点や評価基準は異なります。すべての項目に機械的に対応するのではなく、自分のサイト構成や想定するエージェントの挙動に照らして必要な対策を精査したうえで、商品検索、在庫・空室照会、フィルタリングといった呼び出し頻度の高い導線から `document.modelContext.registerTool()` を段階的に公開していくと、スクレイピング起因のエラーや高コスト体質を効率よく改善できます。登録したツールのスキーマ検証や実行テストは、[Chrome DevTools での WebMCP デバッグガイド](https://developer.chrome.com/docs/devtools/application/webmcp) や [Model Context Tool Inspector 拡張機能](https://chromewebstore.google.com/detail/model-context-tool-inspec/gbpdfapgefenggkahomfgkhfehlcenpd) を使ってローカル環境から確認できます。

## まとめ

AI エージェントに対してサービスを開く手段は、API や CLI、リモート MCP サーバーだけではありません。ウェブサイトそのものを対象としたアプローチも、単純な HTML 取得と Markdown 配信、ヘッドレスブラウザによる動的描画の読み取り、画面を自律操作する browser use、そしてページ自身が構造化ツールを公開する [WebMCP](https://developer.chrome.com/docs/ai/webmcp) まで多様に広がっています。

こうした個別の技術は、IETF や W3C、Chrome・Edge といったブラウザベンダーによる標準化と並行して、Cloudflare や Shopify・Stripe といったプラットフォーム側が大規模な実装と普及を押し進めていることが特徴です。まずは配信設定やセマンティックな HTML を整え、WebMCP を用いて主要な導線から段階的にツールを公開していくことが、人間のユーザーにとっても AI エージェントにとっても使いやすいウェブサービスを作る最も確実な一歩になります。

ただし、ここまでに見てきたのは認証の手前にある公開ウェブ領域の話です。もしユーザーが「まだログインしていない旅行サービスで、貯まったマイルを使って予約して」「EC サイトの購入履歴から返品手続きをして」と頼んだとき、AI エージェントはいったいどうやってあなたのウェブサイトへ安全にログインしているのでしょうか？　次の記事では、LLM にパスワードを見せないログイン手法の最前線と、サーバー側から見た構造的な課題に踏み込みます。

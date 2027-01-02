---
layout: post
lang: ja
title: AI エージェントはあなたのウェブサイトにどうログインしているのか
description: AI エージェントは人間向けのログイン画面を持つウェブサイトにどうやってサインインしているのか。OpenAI、Anthropic、Meta、Google などの実装と、サーバー側から見た「なりすまし」の課題を解説します。
date: 2026-12-13
organic: 60
image:
  feature: /2026/ai-agent-web-login-featured.jpg
tags:
  - AI Agents
  - Authentication
  - Security
  - Browsers
---

[前回の記事](/2026/11/ai-agent-web-browsing.html)では、AI エージェントが公開されているウェブページをどのように読み取り、操作しているのかを 4 つの側面（URL の直接取得と Markdown 変換、ヘッドレスブラウザとエッジでの識別、browser use、WebMCP）に分けて整理しました。しかし、AI エージェントがユーザーの代わりに「貯まったマイルで航空券を予約する」「EC サイトの購入履歴から返品を申請する」「契約中のプランを確認する」といった個人アカウントの操作へ踏み込んだ瞬間、避けて通れない大きな壁が現れます。それがログインです。

<!-- excerpt -->

この記事で扱うのは、開発者向けに提供されたバックエンド API や CLI、あるいはリモート MCP サーバーへ OAuth トークンで接続するような API 連携ではありません。あくまで、AI エージェントが何らかのブラウザを使って人間向けのログイン画面を持つ通常のウェブサイトへアクセスし、どうやってサインインしているのかというお話です。

ユーザーからすれば「AI に ID とパスワードを渡せばよいのでは？」と素朴に考えがちですが、それを許すと生のパスワードがプロンプト履歴や画面のスクリーンショット、コンテキストウィンドウ、さらにはモデルの学習パイプラインへ流れ込む恐れがあります。さらに、悪意あるウェブページに仕込まれた間接プロンプトインジェクションによって外部へ送信されてしまうリスクも無視できません。そのため現在、AI エージェント事業者やセキュリティベンダーは、LLM に生のパスワードなどのクレデンシャルを極力見せない設計原則を掲げ、隔離の仕組みや人間の介入フローを組み合わせてログインを実現しています。

## AI エージェント向けブラウザの現行アプローチ

では、実際に各 AI エージェントはどのようなアーキテクチャでウェブサイトへのログインを乗り越えているのでしょうか。クレデンシャルをどこに保持し、どの境界でモデルから隔離するかという観点で、代表的なアプローチを見ていきます。

### OpenAI / ChatGPT

OpenAI は 2026 年 8 月に単体ブラウザの [ChatGPT Atlas を終了](https://help.openai.com/en/articles/20001371-evolving-atlas-into-chatgpt-for-browser-based-agentic-work)して以降、ローカル（手元の環境）で動かすブラウザと、クラウド上で動かすブラウザの 2 系統を使い分けています。ローカル側では [ChatGPT デスクトップアプリ](https://openai.com/chatgpt/download/)に組み込まれた内蔵ブラウザ [ChatGPT Built-in Browser](https://help.openai.com/en/articles/20001277-using-the-built-in-browser-in-the-chatgpt-desktop-app) と、普段使っている Chrome などのブラウザを ChatGPT から操作できる公式の[ブラウザ拡張機能](https://chromewebstore.google.com/detail/chatgpt/hehggadaopoacecdllhhajmbjkdcmajg)を提供しています。前者の内蔵ブラウザは外部ブラウザとは独立したローカルプロファイルを持ち、パスワード管理や Autofill、1Password などの拡張機能にも対応しています。一方、ウェブ版（`chatgpt.com`）やモバイル版の ChatGPT Work でブラウジングが必要になった場合は、クラウド側で非同期にタスクを自律実行するリモートブラウザ基盤 [ChatGPT Cloud Browser](https://help.openai.com/en/articles/20001280-using-cloud-browser-in-chatgpt) が起動します。ローカル側とクラウド側ではセッションが分かれており、プロファイルや Cookie は同期されません。

このうちクラウド上のブラウザ（ChatGPT Cloud Browser）がログイン画面に到達すると、エージェントは自動操作を一時停止します。まず接続先の URL やフォームにフィッシングの兆候がないかを事前検証し、問題がなければクライアント側に専用の入力モーダルを表示します。ユーザーがそこへクレデンシャルを入力すると、そのデータはモデルを経由せずリモートブラウザへ直接渡されます。[OpenAI のクラウド側にはパスワード自体は保存されず](https://help.openai.com/en/articles/20001280-using-cloud-browser-in-chatgpt)、ログイン成功後にサイトから発行されたセッション Cookie のみが保持される仕組みです。また、後述する 1Password for Agents を通じた [ChatGPT Work との連携](https://support.1password.com/1password-chatgpt-work/) にも対応しています。

{% Tweet "https://x.com/ChatGPT/status/2092366556584153249" %}

### Anthropic / Claude

Claude の公式ブラウザ機能では、手元の Chrome を直接操作する拡張機能の [Claude in Chrome](https://chromewebstore.google.com/detail/claude/fcoeoabgfenejglbffodgkkbkcdhcgfn) と、Claude Cowork 用に [Claude Desktop](https://claude.com/download) へ組み込まれた[内蔵ブラウザ](https://claude.com/blog/cowork-built-in-browser/)を使い分けています。Cowork のタスク自体はクラウド上で実行されますが、[内蔵ブラウザは Claude Desktop の中で動作する](https://support.claude.com/en/articles/16607400-use-the-built-in-browser-in-claude-cowork#:~:text=The%20built%2Din%20browser%20lives%20in%20the%20desktop%20app)ため、利用中は Claude Desktop を起動しておく必要があります。

この Cowork の内蔵ブラウザは普段使っているブラウザとは完全に分離されており、タブやブックマーク、保存されたパスワードを Claude が参照できない設計になっています。代わりに、ユーザーが Chrome、Firefox、Edge から[必要なドメインの Cookie だけを選択的にインポートする](https://support.claude.com/en/articles/16607400-use-the-built-in-browser-in-claude-cowork#:~:text=Import%20works%20site%20by%20site)方式を採用しています。また、銀行や主要メールサービス、主要な IdP（Identity Provider）といった高リスクドメインは[インポート画面でも例外扱いされており](https://support.claude.com/en/articles/16607400-use-the-built-in-browser-in-claude-cowork#:~:text=Banking%2C%20email%2C%20and%20sign-in%20provider%20sites%20are%20labeled%20and%20listed%20first)、万が一エージェントが暴走しても被害が広がらないよう境界を意識させる設計になっています。なお、内蔵ブラウザ内で直接サインインすることも可能で、パスワード欄やワンタイムコードなどは Claude から見えないよう検出する仕組みを備えています。ただし Anthropic 自身も、[この検出は完全ではない](https://support.claude.com/en/articles/16607400-use-the-built-in-browser-in-claude-cowork#:~:text=catch%20everything)としています。

{% YouTube "63GVebZvqok" %}

### Meta / Muse

Claude の内蔵ブラウザがタスクの実行はクラウドに任せつつ、ブラウザだけは手元のデスクトップアプリで動かしているのとは対照的に、Meta のパーソナル AI エージェント [Muse](https://ai.meta.com/muse/) は[ブラウザも含めてすべてをクラウド上の専用 VM で動かしています](https://muse.ai/blog/security-and-safety-for-ai-agents-our-approach-with-muse#:~:text=is%20an%20isolated%20linux%20box%20with%20a%20browser)。手元で動くブラウザ拡張機能やデスクトップアプリはなく、ユーザーごとに [Muse Secure VM](https://about.fb.com/news/2026/09/introducing-muse-personal-ai-agent/) と呼ばれる環境を割り当てて、AI モデルが動作する実行環境と外部ネットワーク通信を [OS レベルで分離](https://muse.ai/blog/security-and-safety-for-ai-agents-our-approach-with-muse#:~:text=the%20harness%20runs%20in%20its%20own%20isolated%20cell)しています。

Muse は人間向けの汎用パスワードマネージャーとは異なるものの、エージェント専用の [Secure Credentials Store](https://www.meta.com/help/superintelligence/1047255454427887/) を内蔵しています。これは LLM の実行環境の外側で隔離管理されており、サイトの ID とパスワードや API キー、OAuth トークンが保存されます。今回取り上げた中で Muse だけが採用している仕組みが、プロキシ層でのクレデンシャル差し替えです。AI モデルには仮のトークンだけを渡して動作させ、[独立した監視プロセス](https://muse.ai/blog/security-and-safety-for-ai-agents-our-approach-with-muse#:~:text=Sentinel%20is%20a%20separate%20host-side%20agent)が送信先ドメインや権限、ユーザー承認を検証した上で、AI エージェントが直接触れられないレイヤーで[本物のクレデンシャルへ差し替えます](https://muse.ai/blog/security-and-safety-for-ai-agents-our-approach-with-muse#:~:text=replace%20any%20surrogate%20tokens%20with%20the%20real%20credential)。また、ウェブサイトのログイン画面では、[チャット上から人間が VM 内のブラウザを直接引き継げる](https://www.meta.com/help/superintelligence/2124746764949121/)ほか、[1Password for Agents](https://1password.com/partners/meta-muse)（後述）や決済用の [Stripe Link](https://stripe.com/newsroom/news/stripe-helps-meta-muse-shop-with-link)（Link 対応店舗での即時決済に加え、非対応店舗では加盟店や金額、有効期限を限定したワンタイム仮想カードを発行）とも連携し、生パスワードやカード番号をモデルに見せない構成を徹底しています。

{% YouTube "We8BTITLvb4" %}

### Google / Gemini アプリ

[Gemini アプリ（ウェブ版およびモバイル版）でウェブサイト操作を伴うタスクを実行する場合](https://support.google.com/gemini/answer/17094507?hl=en)は、デスクトップ上のローカルな Chrome（後述の Auto Browse）に接続して実行する経路と、クラウド上のリモートブラウザ（VM）を使う経路の両方に対応しています。モバイル版では常にリモートブラウザが使われ、デスクトップ版でも端末を閉じた際や利用できない場合にはリモートブラウザへ切り替わることがあります。

クラウド上のリモートブラウザでウェブサイトへのサインインが必要になった場合は、タスクが一時停止し、チャットのスレッドへ直接パスワードや支払い情報を入力する代わりに、リモートブラウザの操作を引き継いでウェブページ上へ直接入力するようユーザーに求めます。また、ローカルの Chrome とリモートブラウザではデータの保存場所が分離されており、リモートブラウザでの[認証情報を含む Cookie や閲覧データはリモートブラウザ側に保存](https://support.google.com/gemini/answer/13594961?hl=en#pn_what_data)されます。通常の Gemini 履歴を削除してもリモートブラウザ上のデータは消えないため、サインアウトやデータ削除を行いたい場合はリモートブラウザ用の削除設定から個別に消去する設計になっています。

### Google / Gemini in Chrome の Auto Browse

この Gemini アプリがローカルでの実行時に接続するのが、Chrome 側の [Gemini in Chrome の Auto Browse](https://blog.google/products-and-platforms/products/chrome/gemini-3-auto-browse/) です。AI アプリに組み込まれた専用ブラウザではなく、ユーザーが普段使っている汎用ブラウザ自体にエージェント機能を統合している点が特徴です。Auto Browse では普段の Chrome プロファイル上でタスクを実行しつつ、Gemini モデル本体には平文パスワードを渡さず [Google パスワードマネージャーや「Google でログイン（Sign in with Google）」を介してログインを仲介](https://support.google.com/chrome/answer/16821166?hl=en#:~:text=Google%20Password%20Manager%20and%20Sign%20in%20with%20Google)します。

自動サインインが許可されるのはユーザーが事前に承認したサイトに限定されており、決済の確定や SNS への公開投稿といった不可逆な操作の前には停止して確認を求めるよう設計されています。作業中にいつでもサイドパネル上の["Take over task" ボタン](https://support.google.com/chrome/answer/16821166)を押して一時停止し、手動操作へ切り替えることも可能で、仕組み上エージェントがこれらのクレデンシャルに直接触れることはできないよう分離されています。なお、普段の Chrome プロファイル上で動くため、1Password などの通常のブラウザ拡張機能もそのまま利用できます。

{% YouTube "56b9uHAcHYc" %}

## サードパーティのクレデンシャルプロバイダーによる仲介

各ブラウザやエージェント環境が独自にクレデンシャルやセッションを隔離管理するだけでなく、サードパーティのクレデンシャルプロバイダー（パスワードマネージャー）が仲介に入るアプローチも広がっています。

### 1Password によるクレデンシャル仲介

特定のブラウザやエージェントなどの基盤に依存しないクレデンシャルプロバイダーの立場から、モデルへクレデンシャルを露出させない "Zero-Exposure" を製品化している代表例が 1Password です。

まず、Chrome 拡張機能で動く Claude in Chrome 向けには [1Password for Claude](https://1password.com/blog/1password-for-claude) が提供されています。ログイン画面で OS の生体認証（Touch ID や Windows Hello）による承認を求め、承認された瞬間だけモデルをバイパスしてページへ直接入力します。さらに、エージェントがブラウザを操作している間は 1Password 拡張機能の UI 自体を隠してロックダウンし、承認した項目以外の保管庫データへ触れられないようにする ["Agentic Mode"](https://1password.com/blog/1password-for-claude) や、送信に失敗した際の即座な入力値消去も備えています。

{% YouTube "PqEfRAKYrSE" %}

また、2026 年 10 月にはパーソナル AI エージェント全般を対象としたプラットフォーム [1Password for Agents](https://1password.com/blog/1password-for-ai-agents) も発表されました。[ブラウザ、クラウド上のコンピューター、業務アプリにまたがって使える](https://1password.com/blog/1password-for-ai-agents#:~:text=across%20browsers%2C%20cloud%20computers%2C%20and%20work%20applications)とされており、[Meta Muse](https://1password.com/partners/meta-muse)、[Grok Bot](https://marketplace.1password.com/integration/1password-for-grok-bot)、[ChatGPT Work](https://x.com/1Password/status/2130001406513852893) などと連携しています。エージェントがログイン画面に到達すると、ユーザーが手元の 1Password アプリで承認し、1Password が LLM に見せることなくパスワードや OTP などのクレデンシャルをログインフォームへ直接入力します。ChatGPT Work の Cloud Browser のように[クラウド上で動くブラウザに対しても](https://support.1password.com/1password-chatgpt-work/#:~:text=1Password%20fills%20the%20approved%20login)この方法でクレデンシャルを渡せる点は、拡張機能ベースの連携にはない特徴です。

{% YouTube "2KU9vxHJYy4" %}

## サーバーから見れば「人間へのなりすまし」にすぎない

ここまで見てきた通り、ブラウザやエージェントの実行環境側でモデルに生のパスワードやワンタイムコードなどのクレデンシャルを見せない工夫は着実に進んでいます。しかし、ログインを受け入れるウェブサイトのサーバー側から見ると、どれだけパスワードをモデルから隠しても、現在のブラウザ認証は結局のところ、人間本人のセッション Cookie やプライマリクレデンシャルを借りて「AI エージェントがユーザーになりすます」構造のままです。[NIST の記事](https://www.nist.gov/blogs/cybersecurity-insights/back-future-why-agentic-ai-needs-strong-identity-foundation)でも指摘されている通り、この「AI エージェントがユーザーになりすます」構造はウェブサイトに 3 つの構造的な限界を突きつけます。

### 最小権限と委任の欠如

通常のウェブアプリケーションは、セッション Cookie を「ユーザー本人がログインしているもの」として扱います。そのため、たとえユーザーが「ジャケットの返品だけ」を頼んだつもりでも、セッションを借りて動くエージェントには決済カードの変更や退会手続きまでユーザーと同じ権限がすべて与えられてしまいます。メインのセッションを巻き込まずにエージェントの権限だけを切り離したりスコープを絞ったりすることができないため、エージェントがユーザーの指示を取り違えて余計な操作をしてしまっても、サーバー側でそれを止める術がありません。

### エージェント識別と検証の欠如

サーバーのアクセスログや WAF から見ると、顧客が正規に委任したパーソナルエージェントも、スクレイピングや不正アクセスを狙う悪質ボットも、[同じ自動トラフィックに見えてしまいます](https://blog.cloudflare.com/personal-agents-visibility-control/)。特にクラウド型エージェントでは、共有インフラから多数のリクエストが飛ぶため、一部の悪用を止めようとすると正規ユーザーのエージェントまでまとめて巻き添えでブロックされる問題が起きます。実際、ユーザーの手元で動く AI ブラウザ [Perplexity Comet](https://www.perplexity.ai/comet) を巡っては [2026 年 8 月に米第 9 巡回区控訴裁判所が Amazon の差し止め命令を取り消した](https://cdn.ca9.uscourts.gov/datastore/opinions/2026/08/04/26-1444.pdf)一方、クラウド VM 型の Meta Muse に対しては、事前の連携がなく、エージェントであることも名乗らないまま顧客のクレデンシャルを預かってアクセスしている点を巡って [Amazon がアクセスを遮断](https://www.infosecurity-magazine.com/opinions/amazon-metas-ai-shopping-agent/)するなど、サイト運営者との摩擦がすでに表面化しています。

### 監査ログと本人の同意確認の欠如

操作の主体がセッション Cookie 上で人間と区別できないため、「解約手数料の発生や利用規約への同意を、本当に人間本人が承諾したのか、それともエージェントが勝手に進めたのか」をサーバー側の監査ログで証明できません。取引後にユーザーから「自分は同意していない」と異議を申し立てられるリスクを考えれば、航空会社や保険、金融などのサイトがエージェントからのアクセス自体を遮断する判断に傾いても不思議ではありません。

## ウェブサイト側で今できる備え

ここまで見てきた通り、エージェント時代の認証や認可のあり方はまだ発展途上ですが、ウェブサイト側として AI エージェントによるログインや自動化を受け入れる判断をするのであれば、標準仕様に沿ったフォーム実装を保っておくことが重要になります。独自の複雑な DOM 構造や非標準の入力 UI は、エージェントの操作だけでなく、仲介に入るパスワードマネージャーの自動入力フローそのものを破綻させる原因になります。

たとえば、`autocomplete="username"` や `autocomplete="current-password"`、`autocomplete="one-time-code"` といった `autocomplete` 属性を適切にマークアップしたり、`<label>` 要素の紐付けやセマンティックな HTML 構造といったフォームのアクセシビリティを整えたりしておけば、支援技術だけでなくブラウザやエージェントが入力欄の役割を正確に認識しやすくなります。こうした実装方法は [Sign-in form best practices](https://web.dev/articles/sign-in-form-best-practices) で Google のベストプラクティスが解説されています。さらに、[Well-Known Change Password URL（`/.well-known/change-password`）](https://web.dev/articles/change-password-url) を整備しておくことも、パスワードマネージャーやエージェントの仲介フローを安定させる上でおすすめです。

## まとめ

2026 年末の現在、AI エージェントがウェブサイトへログインする仕組みは、チャット欄への生パスワード入力を避け、隔離されたブラウザや VM、クレデンシャルプロバイダーによる直接注入を組み合わせてモデルに生のクレデンシャルを見せない形へと広がってきました。

しかし同時に、どれほどモデルにクレデンシャルを渡さずにログインできたとしても、サーバー視点では「セッション Cookie を借りた人間のなりすまし」の域を出ていないのが現実です。最小限の権限委任ができないこと、正規のエージェントと悪質ボットを見分けられないこと、そして本人が同意して操作したのかを監査ログで証明できないことは、クライアント側の工夫だけでは解決できません。

では、「人間になりすます」のではなく、最初から権限の範囲を絞ってエージェントに代理権を委任するにはどうすればよいのでしょうか。[次の記事](/2027/01/ai-agent-web-delegation.html)では、こうした「なりすまし」の前提をどう乗り越えようとしているのか、標準化団体や業界で進む次世代の認証・認可の議論に目を向けていきます。

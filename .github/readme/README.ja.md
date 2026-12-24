[CNB ミラー](https://cnb.cool/hecoococ/open-deepseek-harness-desktop)

<p align="center">
  <img src="../../apps/desktop/src/icon.png" width="112" alt="Open DeepSeek Harness Desktop アイコン">
</p>

# Open DeepSeek Harness Desktop

<p align="center"><strong>🎉 おめでとうございます！本プロジェクトの画面表示が日本語に対応しました。</strong></p>

<p align="center">
  <strong>すぐに使えて、依存関係の安全性を強化した DeepSeek Harness コミュニティデスクトップ版</strong>
</p>

言語：[简体中文](../../README.md) · [English](README.en.md) · 日本語 · [한국어](README.ko.md) · [Español](README.es.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · [Português](README.pt-BR.md)

> [!IMPORTANT]
>
> **[v0.4.0-alpha.1 を公開しました](https://github.com/flaqai/open-deepseek-harness-desktop/releases/tag/odsh-v0.4.0-alpha.1)** · [CNB](https://cnb.cool/hecoococ/open-deepseek-harness-desktop/-/releases/tag/odsh-v0.4.0-alpha.1) · [SHA256SUMS](https://github.com/flaqai/open-deepseek-harness-desktop/releases/download/odsh-v0.4.0-alpha.1/SHA256SUMS)
>
> [DeepSeek Harness `dsh-v0.4.0-alpha.1`](https://github.com/deepseek-ai/deepseek-harness/releases/tag/dsh-v0.4.0-alpha.1) · DeepSeek 4.1-1017（DeepSeek-V4.1-Flash、1017 更新）に対応。

Open DeepSeek Harness Desktop は、[DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) を基盤とする、コミュニティ運営の独立したデスクトップ配布版です。Node.js、pnpm、Harness ランタイムをインストーラーに同梱し、モデル設定、コーディングセッション、実行履歴、プラグイン、Skill、外部コーディングツール、IM ボットを一つのアプリで扱えます。

> [!NOTE]
>
> 本リポジトリは DeepSeek の公式製品ではありません。現在もプレビュー段階であり、データ形式、互換性ポリシー、インストール方法は今後変更される可能性があります。

## 0.4.0-alpha.1 の新機能

- 上流の 0.4.0-alpha.1 に同期し、ワークスペースで複数のフォルダーを使えるようになりました。初回移行前に重要なデータを自動でバックアップします。会話と添付ファイルも含められます。
- 診断情報を匿名化して書き出したり、セーフモードで修復アシスタントを起動したりできます。デスクトップ版と Web 版の利用状況の収集は既定で無効です。
- Windows ARM64 向けにネイティブインストーラーとポータブル ZIP を提供します。アプリ内更新では現在のアーキテクチャを維持します。

## 現在の主な機能

- **コミュニティ版の設定カスタマイズ**：長押しで並べ替え、グループ間移動、カスタムグループと折りたたみに対応。中央に配置される設定画面とサイドバーを個別にリサイズし、既定のサイズへ戻せます。
- **ローカルのスペルチェックと右クリック操作**：編集可能な入力欄では元に戻す、やり直す、切り取り、コピー、貼り付け、すべて選択と修正候補を利用できます。本文の選択箇所はコピー、現在の会話への引用、新規会話またはサイド会話での質問に使え、自動送信されません。
- **回答の下に生成画像をプレビュー**：回答内の解決可能なローカル画像パスを、回答下のサムネイルとして表示。実行トレースを探さず、プレビューやファイルマネージャーでの表示を直接開けます。
- 同梱の Playwright MCP と Chrome DevTools MCP はローカルの Chrome または Chromium を使用します。公式の Computer Use は OS の権限を使用します。
- **9 言語のインターフェースを標準搭載**：簡体字中国語、英語、日本語、韓国語、ドイツ語、フランス語、スペイン語、ポルトガル語（ブラジル）、ロシア語。追加の言語プラグインなしで、設定から切り替えられます。
- 調整可能な本文、ターン移動、正確な Token 使用量、送信キューを備えた AI 会話ワークスペース。
- 公式設定の独立環境へのコピー、既存ディレクトリの共有、または新規作成。
- 実際の市場データ、カテゴリ、ローカル状態、直接インストールを使うプラグイン探索。
- pnpm、Cordis、Loader を起動前に検査する診断、演習、隔離、復元。
- スクロール、ドラッグによる並べ替え、順序保存に対応した設定ナビゲーション。
- Windows、macOS、Linux のネイティブ配布とデスクトップ統合。

## AI 会話ワークスペース

完了した回答では処理内容と System Prompt を折りたためます。本文幅と文字サイズを調整でき、Markdown 表、コンパクトなターン移動、回答ごとの正確な Token 使用量、ストリーミング中のコードハイライトが長い会話の確認を助けます。

質問履歴は完了、キャンセル、中断を区別するカードで表示されます。セッションを切り替えても未送信の質問は保持され、実行中にも次のメッセージを送信キューへ追加できます。画像はすぐに表示され、圧縮とアップロードはバックグラウンドで続行します。トレース内の画像、ローカルファイルの参照、編集後も維持されるファイル／セッション参照にも対応します。

## 初回起動と独立データ環境

初回起動時に既定の公式 DSH ディレクトリ ~/.dsh を確認します。見つからない場合や未対応の場合も、別の対応ディレクトリを手動で選択するか、空のデスクトップ専用環境を作成できます。

### 独立環境へインポート

設定、資格情報、セッション、ワークスペース情報、Agent プリセット、Skill、接続状態をデスクトップ専用ディレクトリへコピーし、元のディレクトリは変更しません。Profile、node_modules、ロックファイル、プラグイン実体、隔離記録、匿名識別子はコピーしません。プラグインはデスクトップ側で再インストールされ、その後の変更は公式 CLI/Web 環境と共有されません。公式版またはコミュニティ版から新しい独立環境にインポートすると、`attachments/v1` のセッション添付ファイルもコピーされます。既存のディレクトリに不足している添付ファイルは自動で追加されません。

### コミュニティデスクトップ設定を再利用

公式 ~/.dsh は独立環境へのインポート専用です。本アプリの製品識別ファイルまたは有効な旧版デスクトップ設定記録を持つディレクトリは直接再利用できます。認識可能な DSH データがありながら両方の記録がない旧フォルダーでは、旧版 Open DeepSeek Harness Desktop のデータであることを確認してから続行できます。壊れた識別情報や明らかに別製品の識別情報は、互換性のない Profile やプラグインを無断で読み込まないよう引き続き拒否されます。

### 新しく開始

既存の設定、セッション、プラグインを読み込まず、完全に独立した空の環境を作成します。

### 独立データディレクトリを自由に選択

「独立環境へインポート」と「新しく開始」は、続行前に管理された既定位置または空のカスタムフォルダを選択できます。選択した空フォルダがこのクライアント専用のデータルートになり、元の設定は変更も同期もされません。Windows では、増え続けるセッションやプラグイン Profile を D ドライブなどへ置き、C ドライブの負担を減らせます。

**設定 → 一般設定** からデータディレクトリの選択画面を再度開き、確認済みのコミュニティ版のディレクトリを再利用するか、データをインポートするか、新規に設定できます。この画面では公式の `~/.dsh` はインポート元としてのみ選択できます。再起動後に選択が反映されます。起動環境で `DSH_HOME` が指定されている場合、切り替えボタンは表示されません。

セットアップウィザードでは、モデル API Key、スマートフォンアクセス、WeChat／Feishu などの IM ボット、任意の Codex 接続を設定できます。すべての手順はスキップでき、後から設定画面で完了できます。

## プラグインの探索、インストール、更新

「プラグインを探索」は固定リストではなく Plugin Marketplace の実データを読み込みます。人気順とカテゴリ別表示で Star、直近 30 日のダウンロード数、ローカルのインストール状態を確認でき、管理された直接インストールまたは市場の詳細画面へ進めます。

カタログは成功後 24 時間キャッシュされ、カテゴリ切り替えでは再取得しません。インストール状態は開くたびに更新され、手動更新も可能です。ネットワーク障害時は実際の理由を表示し、古いキャッシュがあれば期限切れを明示して閲覧を続けられます。ローカルから導入したプラグインも検証可能なパッケージ情報やリポジトリを保持するため、市場は対応するオンライン出所と「復元」を提示できます。ただしローカル出所自体は更新されず、通常の更新確認にはオンライン版への復元が必要です。

## インポート後のプラグイン復元

独立環境へのインポートでは、プラグイン設定と復元リストだけをコピーし、古い node_modules は採用しません。復元画面は各項目を次の状態で表示します。

- **クライアント提供済み**：同梱プリセットが既に満たしています。
- **確認中**：一時ディレクトリで出所を確認し、現在の Profile は変更しません。
- **オンライン復元可能**：同梱 pnpm で再インストールできます。
- **オンライン出所なし**：パッケージ、リポジトリ、Git 参照が存在しません。
- **一時的に確認不可**：オフライン、タイムアウト、認証、レート制限のため後で再試行できます。

オンライン出所が利用できない場合、ユーザーがソースディレクトリまたは .tgz を選択できます。クライアントはパッケージ名、アーカイブパス、manifest とファイルサイズを検証し、ソースはライフサイクルスクリプトを無効化して再パックします。オンライン／ローカルのどちらも、ビルド許可、共有依存関係診断、必要な隔離を通過します。旧 node_modules や資格情報を含む不明な依存 URL は直接実行しません。

<p align="center">
  <img src="../../assets/readme/imported-plugin-restore-zh.png" width="900" alt="インポート後のプラグイン出所確認とローカル復元">
  <br><sub>プラグインの出所状態、オンライン復元、安全なローカル復元</sub>
</p>

## 強化された診断

第三者プラグインは Host と同じ Node.js プロセスおよび Cordis サービスグラフを共有します。推移依存関係、pnpm のリンク方式、古い Loader エントリだけでも、設定画面が開く前に空のツール呼び出し、.prepare エラー、プラグイン一覧消失を引き起こせます。

そのため診断は通常のプラグインではなく、Profile の構成・起動層で実行されます。第三者コードの実行前に manifest、pnpm-lock.yaml、Workspace 設定、Bundle 順序、実際の依存グラフ、同梱 Host ランタイムを読み取ります。

### 起動時の隔離から実行可能な修復まで

保護は起動とメイン画面を通して続きます。起動層が非互換プラグインを検出して外し、クライアントが隔離結果を通知し、診断画面が原因、元のバージョン、更新または削除の操作を提示します。

<p align="center"><img src="../../assets/readme/diagnostics-startup-quarantine-zh.png" width="900" alt="起動中に非互換 dsh-font を隔離"><br><sub>起動段階で非互換プラグインを検出して隔離</sub></p>

<p align="center"><img src="../../assets/readme/diagnostics-quarantine-notice-zh.png" width="900" alt="起動後に隔離結果を通知"><br><sub>安全にメイン画面へ入り、隔離結果を明示</sub></p>

<p align="center"><img src="../../assets/readme/diagnostics-repair-guidance-zh.png" width="900" alt="診断画面に原因と修復操作を表示"><br><sub>原因、バージョン、元の導入元、実行可能な修復を表示</sub></p>

Cordis の Context、Service、Symbol はバージョン番号だけでなく物理モジュールの同一性に依存します。同じバージョンでも別 real path にある @deepseek-ai/cordis や dsh-tools は別インスタンスです。診断は各ルートプラグインから直接・間接依存をたどり、宣言範囲と解決先を比較します。正しい peerDependencies は誤検出しません。

確認対象には、共有 Host の単一性、Profile とロックファイルの整合性、孤立／重複 Bundle、幽霊プラグイン、pnpm Store、未完了インストール、allowBuilds、prepare 許可、peer 重複排除設定が含まれます。

修復順序は **読み取り専用検査 → 無損失の収束 → 必要な依存だけ再インストール → real path 再検査 → 必要時に隔離** です。健全な Profile では pnpm を実行しません。互換範囲では管理対象の link: override を使いますが、minimumReleaseAge や明示的な allowBuilds: false を緩めません。pnpm が成功しても、物理パスと Loader 状態の再検査に通るまで起動しません。

安全に統一できない場合は、原因となるルートプラグインだけを活動依存と Bundle 順序から外し、元の仕様、バージョン、依存経路、理由、時刻を保存します。物理パッケージが Profile から除かれ、共有 Host が標準コピーを指し、再検査に成功して初めて隔離完了です。つまり、問題を推測で再インストールするのではなく、「誰が、なぜ失敗し、どの保護を適用し、次に何をすべきか」を示します。

診断画面には責任プラグイン、バージョン、隔離理由、依存チェーンの概要が表示されます。再リンクと復元、診断が特定したビルド項目の承認、市場での互換更新検索、完全アンインストールを選択できます。復元後も同じ検査を通過するまでプラグインは再び有効になりません。

### 診断演習センター

開発版とインストール版は、オフラインの固定サンプルで Host の別コピー、孤立 Bundle、欠落モジュール、無効 Patch、重複 Loader、ライフサイクル失敗、ビルド許可、修復中断を再現できます。選択したシナリオを順番に実行し、現在のシナリオ、段階、残りのシナリオ、成否、所要時間を表示します。既定の隔離モードはユーザー Profile を変更せず、高度な実 Profile モードは終了時に復元と再検査を行います。安全な復元を確認できない場合は Profile プラグインを再起動せず、匿名化した JSON／テキスト概要を保存し、JSON レポートを出力できます。

<p align="center"><img src="../../assets/readme/diagnostics-lab-sandbox-zh.png" width="900" alt="診断演習センターの隔離サンドボックス"><br><sub>隔離サンドボックス：ユーザー Profile を変更せず複数の障害を演習</sub></p>

<p align="center"><img src="../../assets/readme/diagnostics-lab-live-profile-zh.png" width="900" alt="診断演習センターの実 Profile モード"><br><sub>高度な実 Profile 演習：実際の隔離、復元、再検査を確認</sub></p>

> [!CAUTION]
>
> このリリースでは、実 Profile 演習が必ず成功するとは限りません。クラッシュする危険性が高いため、事前に設定をバックアップするか、隔離したデータディレクトリを使用してください。このモードを本番環境で使用しないでください。実環境での確認が必要な場合も、一度に有効にするシナリオは 1 件だけにしてください。

## テキスト選択と右クリックメニュー

会話、ツール出力、詳細、ファイルプレビューなどの読み取り専用テキストを選択すると横型ツールバーが表示され、選択部分を右クリックすると縦型の角丸メニューが表示されます。

- **コピー**：選択テキストをシステムのクリップボードへコピーします。
- **新しい会話で質問**：新しい会話を作成し、公式の引用欄へ選択内容を追加します。自動送信しません。
- **会話に追加**：現在の会話の引用欄に追加し、既存の下書きは保持します。
- **サイド会話で質問**：メインの会話を保持したまま、右サイドバーに別の会話を開き、選択内容を引用します。

編集可能な入力欄には独立したメニューがあり、元に戻す、やり直す、切り取り、コピー、貼り付け、すべて選択、ローカルのスペルチェック設定と候補を利用できます。Windows／Linux は辞書を同梱し、macOS はシステムのスペルチェックを使います。入力内容を AI や外部校正サービスへ送信せず、読み取り専用の回答を書き換える修正操作は提供しません。

<p align="center">
  <strong>選択ツールバー</strong><br>
  <img src="../../assets/readme/selection-toolbar-zh.png" width="900" alt="選択後の横型ツールバー">
</p>

<p align="center">
  <strong>右クリックメニュー</strong><br>
  <img src="../../assets/readme/selection-context-menu-zh.png" width="900" alt="選択テキストの縦型右クリックメニュー">
</p>

## デスクトップ体験

- トレイ常駐と完全終了、macOS メニューバー／Windows・Linux トレイからのクイック再起動。
- 起動失敗・復旧通知、固定 Harness ログへの入口、15 秒以上の起動待機表示。
- 一般設定から Release を確認・ダウンロードし、SHA256SUMS を検証してインストーラーを開く機能。
- 同梱 dsh コマンドのシステム PATH への安全な登録と削除。
- Windows／Linux のカスタムタイトルバー、macOS のネイティブ挙動、制限付きクリップボード書き込み。
- Codex と Claude Code は同梱せず、設定 → 外部ツールから必要な公式パッケージだけをオンライン導入します。

### プリセットプラグイン

インストーラーには、Plugin Marketplace、dsh-im、`dsh-pocket`、`@agents-anywhere/dsh-bridge-next`、`@ychris12138/dsh-usage-stats`、`dsh-mermaid`、`dsh-whale-widget`、`@weibaohui/skills-management`、`@dsh-plugins/mcp-panel`、`dsh-context` の 10 個の同梱プリセットが、整合性を検証したローカルアーカイブとして含まれます。Agents Anywhere はユーザーが明示的に有効にするまで無効です。Smooth Stream は起動プリセットに含まれません。`dsh-font` は診断演習用のサンプルとしてのみ同梱します。ユーザーがプリセットをアンインストールした場合、クライアントは自動で再インストールしません。

#### プリセットプラグインへの謝辞

現在の 10 個の同梱プリセットの作者とメンテナーに感謝します：[`dshmarket`](https://github.com/dsh-market/dsh-market), [`@xmanrui/dsh-im`](https://github.com/xmanrui/dsh-im), [`dsh-pocket`](https://github.com/shaobeichen/dsh-pocket), [`@agents-anywhere/dsh-bridge-next`](https://github.com/anywhere-labs/Agents-Anywhere/tree/main/dsh-bridge-next), [`@ychris12138/dsh-usage-stats`](https://github.com/Ychris12138/dsh-usage-stats), [`dsh-mermaid`](https://github.com/MrmoLabs/dsh-mermaid), [`dsh-whale-widget`](https://github.com/MeteorNOX/DeepSeek-Balance-Whale-Widget), [`@weibaohui/skills-management`](https://github.com/weibaohui/skills-management), [`@dsh-plugins/mcp-panel`](https://github.com/seanchen88/dsh-pluginHive/tree/0998f5ac4e730d6c709e0638441892dab172c57e/packages/mcp-panel), [`dsh-context`](https://github.com/bowenliang123/dsh-context)。MCP パネルは dsh-pluginHive の MCP サブパッケージです。本プロジェクトはデスクトップ統合と整合性を検証した配布を担当し、コード、素材、ライセンスと保守は各プロジェクトに帰属します。同梱する操作機能の依存関係を提供する Playwright MCP、Chrome DevTools MCP、Cua Driver のメンテナーにも感謝します。DSH Smooth Stream は現在の起動プリセットではありませんが、これまでの貢献に感謝します。

既存の Pocket のインストールと設定はアップグレード後も保持され、プラグイン管理から手動でアンインストールできます。

<p align="center"><img src="../../assets/readme/preset-im-robot-zh.png" width="900" alt="dsh-im で WeChat などの IM ボットを接続"><br><sub>IM ボット：WeChat、Feishu、DingTalk、WeCom、QQ、Slack、Telegram、Discord、WhatsApp に接続</sub></p>

上書きインストール時は、記録、依存宣言、Bundle 登録、実際のパッケージ版を照合します。デスクトップ管理の旧版だけをトランザクションで更新し、ユーザーの新版、独自ソース、明示的な削除、スナップショットの固定版は保持します。オンライン registry へ切り替える場合のみ **復元** を明示的に選択します。

<p align="center"><img src="../../assets/readme/preset-plugin-restore-online-zh.png" width="900" alt="ローカルのプリセットをオンライン版へ復元"><br><sub>オンライン registry ソースへ切り替える場合に「復元」を使用</sub></p>

### 設定ナビゲーションのカスタマイズ

設定項目を 200ms 長押しすると、並べ替え、グループ間移動、独立した位置への配置ができます。カスタムグループは開閉でき、長い名前は折り返し、挿入マーカーで移動先を示します。ドラッグ中に周囲の行が場所を空け、最終レイアウトを保存します。設定画面は端をドラッグして制限内でリサイズでき、常に中央に配置されます。スクロールバーの隣の独立した区切り線でサイドバー幅を調整し、設定メニューで既定のサイズに戻せます。スクロールバーはその列にマウスを置いたときだけ太くなり、幅調整のハンドルとは分離されています。ヘッダーからログと設定ファイルを開けます。

<p align="center"><img src="../../assets/readme/settings-navigation-reorder-zh.png" width="900" alt="旧版の並べ替え例。現在は長押しドラッグ、グループ化、サイズ変更に対応しています"><br><sub>旧版の並べ替え例。現在は長押しドラッグ、グループ化、サイズ変更に対応しています</sub></p>

### 実験的な操作機能

**設定 → ツールと機能** から Browser Use、Computer Use、Auto review を管理できます。Playwright MCP、Chrome DevTools MCP の接続プラグインと依存関係はインストーラーに含まれ、オフラインで構成できます。Stagehand や Cua Driver MCP などは必要に応じてインストールします。本機のブラウザーを利用でき、既存の選択がない場合のみ、初回設定で Playwright を選択します。既存の選択と明示的な無効化は保持され、サービスは関連するセッションでのみ起動します。Chrome／Chromium がない場合はインストールを案内します。これらは引き続き実験的な機能です。 macOS と Windows では公式の Computer Use が既定で有効です。内蔵プラグインの設定で無効にできます。既存のドライバーが有効で利用可能な場合は引き続き使用します。

## テーマと背景

システム、ライト、ダーク、8 種類の製品テーマ、8 枚の内蔵イラスト、ローカル PNG/JPEG/WebP 背景に対応します。カスタム画像はローカルブラウザストレージだけに保存され、モデルへ送信されません。

<table>
  <tr><th width="50%">テーマ</th><th width="50%">背景</th></tr>
  <tr>
    <td align="center"><img src="../../assets/readme/theme-settings-en.png" alt="テーマ設定"></td>
    <td align="center"><img src="../../assets/readme/background-settings-en.png" alt="背景設定"></td>
  </tr>
</table>

## ダウンロードとインストール

[GitHub Releases](https://github.com/flaqai/open-deepseek-harness-desktop/releases/tag/odsh-v0.4.0-alpha.1) から対象パッケージを入手してください。

| OS | アーキテクチャ | パッケージ |
| --- | --- | --- |
| macOS | Apple Silicon arm64 | DeepSeek-Harness-macos-arm64.dmg |
| macOS | Intel x64 | DeepSeek-Harness-macos-x64.dmg |
| Windows | x64 | [`DeepSeek-Harness-windows-x64.exe`](https://github.com/flaqai/open-deepseek-harness-desktop/releases/download/odsh-v0.4.0-alpha.1/DeepSeek-Harness-windows-x64.exe) / [`.zip`](https://github.com/flaqai/open-deepseek-harness-desktop/releases/download/odsh-v0.4.0-alpha.1/DeepSeek-Harness-windows-x64.zip) |
| Windows | arm64 | [`DeepSeek-Harness-windows-arm64.exe`](https://github.com/flaqai/open-deepseek-harness-desktop/releases/download/odsh-v0.4.0-alpha.1/DeepSeek-Harness-windows-arm64.exe) / [`.zip`](https://github.com/flaqai/open-deepseek-harness-desktop/releases/download/odsh-v0.4.0-alpha.1/DeepSeek-Harness-windows-arm64.zip) |
| Linux | Debian / Ubuntu x64 | DeepSeek-Harness-linux-x64.deb |
| Linux | Fedora / RHEL x64 | DeepSeek-Harness-linux-x64.rpm |

SHA256SUMS で完全性を確認してください。macOS 版は ad-hoc 署名で未公証です。Gatekeeper が阻止した場合は「システム設定 → プライバシーとセキュリティ → このまま開く」を使用してください。Windows では未署名・新規公開アプリの評価警告が出る場合があります。

選択した Release に `DeepSeek-Harness-windows-x64.zip` または `DeepSeek-Harness-windows-arm64.zip` がある場合は、全体を独立したフォルダーに展開して `Open DeepSeek Harness Desktop.exe` を実行できます。ZIP 版はインストール不要で、インストール用のレジストリ登録や PATH の自動登録を行いません。設定と履歴は通常のユーザーデータディレクトリに保存され、ZIP フォルダーを移動しても一緒には移動しません。既存のインストール先に上書き展開しないでください。公開済み 0.2.2-rc.5 には Windows ZIP も含まれています。

旧プログラムフォルダーを手動で削除すると、残ったインストール記録によって再インストールできない場合があります。汎用修復ツールは [`tools/windows-install-repair/`](../../tools/windows-install-repair/README.md) にあります。このツールを含む Windows ビルドでは、プログラムフォルダー内の `resources/support/windows-install-repair/` にも配置されます。本アプリの登録情報を検証し、ユーザーの確認後にバックアップしてから修復します。設定、履歴、プログラムファイルは削除しません。

## ソースから実行

Node.js ^22.19.0 または 24 以降と pnpm 11.7.0 を用意し、次を実行します。

    git clone https://github.com/flaqai/open-deepseek-harness-desktop.git
    cd open-deepseek-harness-desktop
    pnpm install
    pnpm run build
    pnpm run dev:desktop

ソースから Web 版のみを起動するには `pnpm dsh web` を使います。Web 版は `DSH_HOME`（未設定時は通常 `~/.dsh`）、インストール版 Desktop は現在選択されているディレクトリを使います。インポートしたデータは元のディレクトリと同期されません。

## セキュリティ、コミュニティ、ライセンス

Renderer は Node 統合を無効化し、context isolation と Chromium sandbox を有効化しています。ナビゲーションは Harness の正確な loopback origin に限定され、任意コマンド、ファイル、URL を扱う汎用 bridge は提供しません。API Key は Harness の資格情報サービスで管理してください。

- [ユーザーガイド](../../docs/user/guide/index.md)、[プラグインガイド](../../docs/user/develop/framework/index.md)、[Skill ガイド](../../docs/subsystems/skills.md)
- 不具合と提案：[GitHub Issues](https://github.com/flaqai/open-deepseek-harness-desktop/issues)
- 上流：[DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)

Open DeepSeek Harness Desktop は [MIT License](../../LICENSE) で公開されています。第三者ライセンスは [THIRD_PARTY_NOTICES.md](../../THIRD_PARTY_NOTICES.md) を参照してください。

## Friends

- [DSHFind](https://dshfind.com/zh) — DeepSeek Harness の中国語学習・共有コミュニティ。

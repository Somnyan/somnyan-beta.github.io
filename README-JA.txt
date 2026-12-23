SOMNYAN IN-TER-FACE / SITE STARTER

■ 起動
index.html をブラウザで開くか、フォルダ全体をWebサーバーへアップロードしてください。
ローカルでAPI取得やフォームをテストする場合は、簡易Webサーバー経由で開いてください。

■ 最初に設定するファイル
js/config.js

streamUrl:
  AzuraCastの公開ストリームURL。管理画面のStation Profile / Streamers等で確認。
apiUrl:
  https://あなたのAzuraCastホスト/api/nowplaying/ステーション短縮名
scheduleEmbedUrl:
  AzuraCastのスケジュールウィジェットURL。
各SNS URL、shopUrlも実際のリンクに置き換えてください。

■ 注意：現状はフロントエンドのスターターです
1) SUBMITフォームは送信先が未設定です。submissionEndpointを指定するだけでは不十分な場合があり、
   サーバー側でファイル受信・検証・安全な保管・通知を実装してください。
2) Cloudflare Turnstileはサーバー側でトークン検証を実装してから有効化してください。
3) SUBMITはハッシュルートで、表示時にnoindex,nofollowを設定します。
   ただしこれはアクセス制御ではありません。URLを知る人の閲覧やボット送信を防ぐには、
   サーバー側の認証・Turnstile検証・レート制限等が必要です。
4) 直接ライセンス、JASRACおよび海外著作権管理団体に関する文言は法的確認が必要です。
5) stream URLがHTTPSであること、公開サイトと同一オリジンでなくてもCORSを必要としない
   音声ストリーム構成であることを確認してください。

■ ページ遷移と再生
ハッシュルーティング方式です。audio要素は共通ヘッダー内に一つだけ存在し、
ページ切り替え時に再生成しないため、通常のページ内遷移では再生が継続します。
ブラウザやOSがタブを破棄・停止した場合、通信が切断された場合は継続を保証できません。

■ AzuraCast Now Playing
公式仕様: https://www.azuracast.com/docs/developers/now-playing-data/
本実装は公開Now Playing APIを20秒ごとにポーリングします。

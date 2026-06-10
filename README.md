# LivePet

LivePet は、配信中のコメント・Bits・フォロー・サブスク・YouTube Live のコメント/いいね/登録者数増加などを EXP に変換し、OBS 上の配信ペットを育てる視聴者参加型ツールです。

目的は「かわいい表示」だけではなく、コメント数、視聴維持、常連化、投げ銭/支援導線を増やす配信ゲーム化です。

## 主な機能

- Twitch ログイン
- YouTube / Google ログイン
- Twitch チャットコメント取得
- YouTube Live 接続
- YouTube Live コメント取得
- YouTube いいね数の増加を EXP 化
- YouTube チャンネル登録者数の増加を EXP 化
- Supabase Database / Realtime
- OBS Browser Source 用オーバーレイ
- Twitch / YouTube 別ダッシュボード
- Twitch / YouTube 別ペット・設定・OBS URL
- ダッシュボード内 OBS プレビュー
- 進化ステージの自由追加
- 進化画像アップロード
- テストイベント送信
- `PlatformAdapter` による Twitch / YouTube / TikTok / Kick 拡張構成

## 必要な環境変数

`.env.example` を `.env.local` にコピーして設定します。

```env
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
TWITCH_CLIENT_ID=
TWITCH_CLIENT_SECRET=
TWITCH_REDIRECT_URI=http://localhost:3005/auth/callback
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
GOOGLE_REDIRECT_URI=http://localhost:3005/api/youtube/auth/callback
ADMIN_EMAILS=
NEXT_PUBLIC_APP_URL=http://localhost:3005
```

`SUPABASE_SERVICE_ROLE_KEY`、Twitch/Google の Client Secret はクライアントへ出さないでください。
`ADMIN_EMAILS` には管理者画面を見られるメールアドレスをカンマ区切りで設定します。

例:

```env
ADMIN_EMAILS=owner@example.com,staff@example.com
```

## Supabase セットアップ

1. Supabase プロジェクトを作成します。
2. SQL Editor で `supabase/schema.sql` を実行します。
3. 既存DBへ追加反映する場合は、`supabase/migrations/` の未実行SQLも順番に実行します。
4. Project Settings > API から以下を `.env.local` に入れます。
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
5. Authentication > URL Configuration を設定します。
   - Site URL: `http://localhost:3005`
   - Redirect URLs: `http://localhost:3005/auth/callback`
6. Realtime は `pets`、`pet_events`、`pet_settings`、`pet_evolution_stages` を対象にします。

追加反映で重要なSQL:

```txt
supabase/migrations/20260602_youtube_support.sql
supabase/migrations/20260605_platform_dashboards.sql
```

## Twitch OAuth 設定

1. [Twitch Developer Console](https://dev.twitch.tv/console/apps) でアプリを作成します。
2. OAuth Redirect URL に Supabase Auth の Callback URL を登録します。
   - `https://<your-project-ref>.supabase.co/auth/v1/callback`
3. Supabase > Authentication > Providers > Twitch を有効化します。
4. Twitch の Client ID / Client Secret を Supabase Provider に設定します。
5. `.env.local` に `TWITCH_CLIENT_ID`、`TWITCH_CLIENT_SECRET`、`TWITCH_REDIRECT_URI` を設定します。

Twitch スコープ:

```txt
user:read:email chat:read bits:read channel:read:subscriptions moderator:read:followers
```

## YouTube OAuth 設定

1. Google Cloud Console でプロジェクトを作成します。
2. YouTube Data API v3 を有効化します。
3. OAuth consent screen を設定します。
4. OAuth 2.0 Client ID を作成します。
5. Authorized redirect URI に以下を追加します。
   - `https://<your-project-ref>.supabase.co/auth/v1/callback`
   - `http://localhost:3005/api/youtube/auth/callback`
6. Supabase > Authentication > Providers > Google を有効化します。
7. Google の Client ID / Client Secret を Supabase Provider に設定します。
8. Client ID / Client Secret を `.env.local` にも設定します。

必要スコープ:

```txt
https://www.googleapis.com/auth/youtube.readonly
```

YouTube のチャンネル登録は、視聴者名つきイベントとして完全取得できない制限があります。LivePet では MVP として、チャンネル登録者数が増えた差分を「YouTube登録者」イベントとして EXP 化します。いいねも同様に動画統計の差分から EXP 化します。

## ローカル起動

```bash
npm install
npm run dev
```

ブラウザで開きます。

```txt
http://localhost:3005
```

型チェック:

```bash
npm run typecheck
```

## OBS への貼り付け

1. Twitch配信なら `/dashboard/twitch`、YouTube配信なら `/dashboard/youtube` を開きます。
2. 各画面の OBS 表示用URLをコピーします。
3. Twitch用とYouTube用のOBS URLは別です。貼り間違えないようにしてください。
4. OBS で Browser Source を追加します。
5. コピーした URL を貼ります。
6. ダッシュボードの OBS 幅/高さと、OBS Browser Source の幅/高さを合わせます。

URL には `overlay_token` が入っています。配信画面などで公開しないように扱ってください。

## テストイベント

各ダッシュボードのテストイベントから送信できます。

Twitch画面:

- コメント
- Bits
- フォロー
- サブスク

YouTube画面:

- コメント
- いいね
- チャンネル登録
- メンバー

送信すると `/api/test-events/[type]` から共通の `PlatformEvent` に変換され、`src/lib/petEngine.ts` の EXP 計算を通って `pets` と `pet_events` が更新されます。OBS 画面は Supabase Realtime と定期取得で反映されます。

## 管理者用モニター管理画面

`/admin/monitors` は運営者専用の配信者管理画面です。`ADMIN_EMAILS` に登録されたメールでログインしている場合だけ表示されます。

できること:

- 登録配信者一覧の確認
- Twitch / YouTube Live の連携状態確認
- プラットフォーム別のペット状態、進化数、最終イベント確認
- OBS URL の確認とコピー
- 管理者による代理テストイベント送信
- 管理者自身のペット設定・進化設定をテンプレートとして適用

通常の配信者やモニターにはこの画面は表示されません。管理者APIもすべてサーバー側で `ADMIN_EMAILS` を確認します。

## YouTube Live の使い方

1. `.env.local` に Google OAuth 情報を設定します。
2. Supabase に `20260602_youtube_support.sql` と `20260605_platform_dashboards.sql` を実行します。
3. トップページで `YouTubeで始める` を押すか、`/dashboard/youtube` で `YouTubeで連携` を押します。
4. YouTube / Google アカウントを許可します。
5. YouTube でライブ配信を開始します。
6. `/dashboard/youtube` で YouTube Live の `接続開始` を押します。

取得するイベント:

- ライブチャットコメント: `comment`
- メンバー加入系: `join`
- ギフトメンバーシップ/Super Chat 系: `gift`
- いいね数の増加: `like`
- 登録者数の増加: `follow`

## API

- `POST /api/events/ingest`
- `POST /api/pets/reset`
- `POST /api/test-events/comment`
- `POST /api/test-events/bits`
- `POST /api/test-events/follow`
- `POST /api/test-events/subscribe`
- `POST /api/test-events/like`
- `POST /api/test-events/join`
- `POST /api/twitch/chat/start`
- `POST /api/twitch/chat/stop`
- `GET /api/twitch/chat/status`
- `GET /api/youtube/auth/start`
- `GET /api/youtube/auth/callback`
- `POST /api/youtube/live/start`
- `POST /api/youtube/live/stop`
- `GET /api/youtube/live/status`

## 拡張方針

共通イベント型は `src/platforms/types.ts` にあります。

```ts
type PlatformEvent = {
  platform: "twitch" | "youtube" | "tiktok" | "kick";
  type: "comment" | "bits" | "follow" | "subscribe" | "gift" | "like" | "join";
  streamerId: string;
  viewerId: string;
  viewerName: string;
  message?: string;
  amount?: number;
  rawPayload?: Record<string, unknown>;
  occurredAt: string;
};
```

プラットフォーム依存処理は `PlatformAdapter` に閉じ込めます。`petEngine` や UI は `PlatformEvent` だけを扱うことで、YouTube / TikTok / Kick を追加しやすくしています。

実装場所:

- Twitch: `src/platforms/twitch/TwitchAdapter.ts`
- YouTube: `src/platforms/youtube/YouTubeAdapter.ts`
- TikTok 雛形: `src/platforms/tiktok/TikTokAdapter.ts`

## 今後の候補

- YouTube Super Chat の金額別EXP
- YouTube メンバーシップギフトの専用演出
- ランキング
- Stripe 決済
- 有料ペットスキン
- 配信者ごとのカスタムペット販売
- 常駐Worker化

ローカルMVPでは Next.js サーバープロセス内で Twitch/YouTube の監視を動かします。本番では、長時間常駐する配信監視処理を Worker や別サービスへ分離するのがおすすめです。

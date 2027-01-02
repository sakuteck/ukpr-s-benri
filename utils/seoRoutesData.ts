export const SITE_NAME = 'UKPR-S便利ツール';
export const DEFAULT_SITE_ORIGIN = 'https://ukpr-s.pages.dev';

export interface ToolRouteEntry {
  id: string;
  path: string;
  name: string;
  title: string;
  description: string;
  applicationCategory: string;
}

export const TOOL_ROUTES: ToolRouteEntry[] = [
  {
    id: 'HOME',
    path: '/',
    name: 'ホーム',
    title: 'UKPR-S便利ツール – PC・スマホで使える無料Webツール集',
    description:
      'PDF編集・MIDIピアノ再生・漢字練習帳・100マス計算・画像加工・タイマーなど、日々の「ちょっと面倒」をブラウザだけで解決する無料便利ツール集です。',
    applicationCategory: 'UtilitiesApplication',
  },
  {
    id: 'MIDI_PIANO',
    path: '/midi-piano',
    name: 'MIDIピアノ再生',
    title: 'MIDIピアノ再生 – 楽譜・ピアノロール連動 | UKPR-S便利ツール',
    description:
      'MIDIファイルをグランドピアノ音源でブラウザ再生。リアルタイム楽譜表示・ピアノロール・鍵盤連動に加え、バックグラウンド再生にも対応した無料Webプレイヤーです。',
    applicationCategory: 'MultimediaApplication',
  },
  {
    id: 'MIDI_TO_TEXT',
    path: '/midi-to-text',
    name: 'MIDIテキスト変換',
    title: 'MIDIテキスト変換 – CSV・JSON・YAML出力 | UKPR-S便利ツール',
    description:
      'MIDIファイルを読み込み、ノートやテンポなどのイベント情報をテキスト・CSV・JSON・YAML形式で高精度に解析・変換してダウンロードできます。',
    applicationCategory: 'MultimediaApplication',
  },
  {
    id: 'RADIUS_MEASURER',
    path: '/radius-measurer',
    name: '目視半径測定機',
    title: '目視半径測定機 – 実寸グリッド・R測定 | UKPR-S便利ツール',
    description:
      '画面上に実寸1cmグリッドと基準円弧（R）を重ねて、実物の曲率半径や角丸の大きさを目視で直感的に測定できるデジタル定規ツールです。',
    applicationCategory: 'UtilitiesApplication',
  },
  {
    id: 'PDF_EDITOR',
    path: '/pdf-editor',
    name: 'PDF万能エディター',
    title: 'PDF編集・結合・分割・OCR – 無料Webツール | UKPR-S便利ツール',
    description:
      'PDFの結合・分割・ページ並べ替え・画像化・OCR文字認識・暗号化まで、サーバーアップロードなしのブラウザ完結で安全に処理できる無料PDFエディターです。',
    applicationCategory: 'UtilitiesApplication',
  },
  {
    id: 'KANJI_PRACTICE',
    path: '/kanji-practice',
    name: '漢字練習帳作成',
    title: '漢字練習帳・プリント作成メーカー | UKPR-S便利ツール',
    description:
      'マス目数や用紙サイズ、フォント、お手本文字を自由に指定して、家庭学習や学校でそのまま印刷・PDF保存できるオリジナルの漢字練習プリントを作成できます。',
    applicationCategory: 'EducationalApplication',
  },
  {
    id: 'MATH_DRILL',
    path: '/math-drill',
    name: '100マス計算',
    title: '100マス計算プリント自動生成・PDF印刷 | UKPR-S便利ツール',
    description:
      'たし算・ひき算・かけ算などの算数基礎練習用100マス計算プリントをワンクリックで自動生成。解答付きでPDF保存や印刷に対応しています。',
    applicationCategory: 'EducationalApplication',
  },
  {
    id: 'SEAT_CHANGE',
    path: '/seat-change',
    name: '席替えお助け',
    title: '席替えお助けメーカー – 席固定・発表演出付き | UKPR-S便利ツール',
    description:
      '座席レイアウト作成や前列優先などの席固定に対応したクラス・グループ向け席替えツール。盛り上がるアニメーション付きの発表モードも搭載しています。',
    applicationCategory: 'EducationalApplication',
  },
  {
    id: 'TIME_MANAGER',
    path: '/timer',
    name: '時間管理ツール',
    title: '時計・タイマー・ストップウォッチ | UKPR-S便利ツール',
    description:
      '見やすいデジタル時計、カウントダウンタイマー、ストップウォッチをひとつに統合。全画面表示にも対応し、勉強やプレゼンテーションに最適です。',
    applicationCategory: 'UtilitiesApplication',
  },
  {
    id: 'CALENDAR',
    path: '/calendar',
    name: 'シンプルカレンダー',
    title: 'シンプルカレンダー – 予定・日記メモ | UKPR-S便利ツール',
    description:
      '登録不要でブラウザにすぐ書き込める軽量カレンダー＆日記メモツール。JSONファイルでのバックアップ書き出し・復元にも対応しています。',
    applicationCategory: 'UtilitiesApplication',
  },
  {
    id: 'MICROWAVE',
    path: '/microwave',
    name: 'レンジ計算機',
    title: '電子レンジ加熱時間変換（500W/600W計算） | UKPR-S便利ツール',
    description:
      '500W表記の加熱時間を600Wや1000Wなどお使いの電子レンジのワット数に瞬時に換算。お弁当や冷凍食品の温め時間を秒単位で計算します。',
    applicationCategory: 'UtilitiesApplication',
  },
  {
    id: 'IMAGE_EDITOR',
    path: '/image-editor',
    name: '画像エディター',
    title: '簡易画像エディター – 補正・回転・トリミング | UKPR-S便利ツール',
    description:
      '画像の明るさ・コントラスト・彩度調整、回転、サイズ変更などをブラウザ上で軽快に行えるシンプル＆安全なオンライン画像編集ツールです。',
    applicationCategory: 'DesignApplication',
  },
  {
    id: 'STOP_MOTION',
    path: '/stop-motion',
    name: 'こまどりアニメ作成',
    title: 'こまどりアニメ作成 – 写真から動画生成 | UKPR-S便利ツール',
    description:
      '複数の写真を並べて再生速度や順序を調整し、オリジナルのストップモーション（こまどり）アニメーション動画をブラウザで簡単に作成できます。',
    applicationCategory: 'MultimediaApplication',
  },
  {
    id: 'SEQUENCE_GENERATOR',
    path: '/sequence-image',
    name: '連番画像メーカー',
    title: '連番画像一括生成 – PNG/SVG・ZIP保存 | UKPR-S便利ツール',
    description:
      '数字や文字の連番ラベル画像をフォント・配色を指定して一括生成。PNG・SVG形式でまとめてZIPダウンロードできます。',
    applicationCategory: 'DesignApplication',
  },
  {
    id: 'COLOR_PALETTE',
    path: '/color-palette',
    name: 'カラーパレット',
    title: '配色・カラーパレットジェネレーター | UKPR-S便利ツール',
    description:
      'デザインやWeb制作に使える調和のとれた配色パターンをワンクリックで生成。色ロック機能やHEX/RGBコードのワンタッチコピーに対応しています。',
    applicationCategory: 'DesignApplication',
  },
  {
    id: 'SVG_EDITOR',
    path: '/svg-editor',
    name: 'SVGエディター',
    title: 'SVG図形エディター＆コード生成 | UKPR-S便利ツール',
    description:
      '図形を直感的に配置・編集してクリーンなSVGコードをリアルタイム生成。アイコン素材やWebパーツの軽量作成・保存に便利です。',
    applicationCategory: 'DesignApplication',
  },
  {
    id: 'SVG_TO_PNG',
    path: '/svg-to-png',
    name: 'SVG-PNG変換',
    title: 'SVGから高解像度PNG変換コンバーター | UKPR-S便利ツール',
    description:
      'SVGファイルを任意の解像度（px・cm指定対応）の透過PNG画像へロスレス変換。印刷用・Web用の書き出しにすぐ使えます。',
    applicationCategory: 'DesignApplication',
  },
  {
    id: 'PNG_TO_ICO',
    path: '/favicon-maker',
    name: 'favicon作成（PNG→ICO）',
    title: 'favicon.ico作成 – PNGからマルチサイズ変換 | UKPR-S便利ツール',
    description:
      'PNG画像からWebサイト用のfavicon（.ico形式）を作成。16x16からマルチサイズアイコンを一括バンドルしてダウンロードできます。',
    applicationCategory: 'DeveloperApplication',
  },
  {
    id: 'SQLITE_MANAGER',
    path: '/sqlite-viewer',
    name: 'SQLiteビューアー',
    title: 'ブラウザSQLiteビューアー＆SQL実行ツール | UKPR-S便利ツール',
    description:
      'SQLiteデータベースファイル（.db / .sqlite）をローカルのままブラウザで開き、テーブル閲覧やSQLクエリ実行・CSVエクスポートが行えます。',
    applicationCategory: 'DeveloperApplication',
  },
  {
    id: 'DRIVE_CONVERTER',
    path: '/drive-url',
    name: 'Google Drive URL変換',
    title: 'Google Drive共有URL直リンク・埋め込み変換 | UKPR-S便利ツール',
    description:
      'Googleドライブの共有リンクを画像埋め込み用URLや直接ダウンロードURL、動画プレビュー用リンクにワンクリックで変換します。',
    applicationCategory: 'UtilitiesApplication',
  },
  {
    id: 'GITHUB_SYNC_GENERATOR',
    path: '/github-sync',
    name: 'GitHub同期ツール',
    title: 'GitHub自動同期スクリプト生成 | UKPR-S便利ツール',
    description:
      'ローカルプロジェクトやAI Studioで作ったコードをGitHubリポジトリへ安全・手軽にプッシュ同期するPythonスクリプトを自動生成します。',
    applicationCategory: 'DeveloperApplication',
  },
];

export function buildStructuredDataJson(
  route: ToolRouteEntry,
  origin: string
): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const url = `${cleanOrigin}${route.path}`;

  if (route.path === '/') {
    return JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: route.title,
      url,
      description: route.description,
      isPartOf: {
        '@type': 'WebSite',
        name: SITE_NAME,
        url: `${cleanOrigin}/`,
      },
      mainEntity: {
        '@type': 'ItemList',
        itemListElement: TOOL_ROUTES.filter((r) => r.path !== '/').map((r, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          name: r.name,
          url: `${cleanOrigin}${r.path}`,
        })),
      },
    });
  }

  return JSON.stringify({
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebApplication',
        name: route.name,
        url,
        applicationCategory: route.applicationCategory,
        operatingSystem: 'All',
        browserRequirements: 'Requires JavaScript',
        description: route.description,
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: 'JPY',
        },
        publisher: {
          '@type': 'Organization',
          name: 'UKPR-S',
          url: `${cleanOrigin}/`,
        },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          {
            '@type': 'ListItem',
            position: 1,
            name: SITE_NAME,
            item: `${cleanOrigin}/`,
          },
          {
            '@type': 'ListItem',
            position: 2,
            name: route.name,
            item: url,
          },
        ],
      },
    ],
  });
}

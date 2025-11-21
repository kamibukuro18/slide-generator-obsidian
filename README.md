# slide-generator-obsidian

**Obsidian SlideGen Plugin**

AI 台本 → 画像生成 → Marp PDF まで一気通貫で自動生成するスライド自動化プラグイン

## 📌 概要

**Obsidian SlideGen Plugin** は、台本形式のテキストから以下を**完全自動生成**するプラグインです。

- スライド構造 JSON（GPT による最適化）
- 画像（OpenAI画像生成）
- SVG 図
- Marp 用 Markdown
- PDFスライド（Marp CLI 経由）

Obsidian 1つだけで、**台本 → PDF スライド** まで一気に生成できます。

## 🎯 機能

### 1. 台本の自動解析
独自フォーマットの台本を読み込み、スライドごとに自動で JSON を生成します。

### 2. スライドタイプの自動判定
以下5種類に分類：
- **strong-title**（強調タイトル）
- **list-table-of-contents**（リスト / 目次）
- **illustrations**（1〜2枚の画像・説明付きパターン）
- **screenshots**（スクリーンショットベース）
- **svg**（数式やフローをSVG化）

### 3. 画像生成
OpenAI の `gpt-image-1` を使い、`illustrations` の description に応じて自動生成。

### 4. Marp スライド自動生成
背景画像、フォント、スタイル、画像レイアウトを全タイプごとに最適化した CSS を自動 inject。

### 5. PDF 出力
`marp CLI` を自動実行して PDF を生成します。

## 📁 フォルダ構成

```text
/slides-out/
   output.md
   output.pdf
   /images/
       img-xxxx.png
   bg.png
   screenshot.jpg

/.obsidian/plugins/obsidian-slidegen-plugin/
   main.js
   manifest.json
   /assets/
       bg.png
       screenshot.jpg
```

## 🛠 必須

- Obsidian（1.4+）
- Marp CLI（グローバルインストール）
- Node.js 18+
- OpenAI API Key（ユーザー側で設定）

## 🚀 使い方

1. Obsidian の右上「スライド生成」ボタンを押す
2. 台本を解析
3. JSON作成
4. 自動画像生成
5. Markdown & PDF 出力

**全部自動で進行します。**

## ⚠ 注意事項

> [!WARNING]
> - API Key は **絶対にリポジトリに含めない**ようにしてください
> - `bg.png` と `screenshot.jpg` は必要に応じて差し替えてください
> - 生成画像の著作権は OpenAI の規約に従います
> - `marp CLI` のパスが環境で異なる場合があります

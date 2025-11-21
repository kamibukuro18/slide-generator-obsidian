const { Plugin, Notice, MarkdownView } = require("obsidian");
const fs = require("fs");
const path = require("path");
const os = require("os");
const { exec } = require("child_process");


const tmpDir = os.tmpdir();
const tmpPdfPath = path.join(tmpDir, `slide-${Date.now()}.pdf`);


const delay = (ms) => new Promise(res => setTimeout(res, ms));

// =========================
// スライド生成 System Prompt
// =========================
const SLIDE_SYSTEM_PROMPT = `
あなたはプレゼンテーションスライド作成のエキスパートです。
与えられた台本のセリフ1つに対して、最も効果的なスライドタイプを選択し、JSON形式で出力してください。

---

## タスク
与えられた台本セリフをもとに、適切なスライド構成を生成してください。

---

## 使用可能なスライドタイプ(4種類)

### 1. strong-title(強調メッセージスライド)
**使用目的**: 重要なメッセージ・テーマ・キーワードを強く打ち出す

**使用条件**:
- テーマやトピックの提示（例: 「今回は〜について解説します」「〜がテーマです」）
- 強調したい重要なメッセージ（例: 「〜が不可欠です」「最も重要なのは〜」）
- セクションの見出しとなる内容

**優先判定**:
- 「この図を見てください」「図で表す」などのビジュアル言及がある → illustrations
- 「画面」「アプリ」「UI」「スクリーンショット」などの実画面言及がある → screenshots
- 「ポイントは〜」「まず〜、次に〜、最後に〜」などのリスト構造がある → list-table-of-contents

**出力形式**:
{
  "type": "strong-title",
  "reference": "セリフの全文をそのまま記載",
  "props": {
    "index": 0,
    "text": "スライドに表示する簡潔なテキスト（重要部分を抽出）"
  }
}


**出力例**:
{
  "type": "strong-title",
  "reference": "今回は「AIの仕組み」をテーマに、特にニューラルネットワークの基本についてわかりやすく解説していきます。",
  "props": {
    "index": 0,
    "text": "AIの仕組み"
  }
}

---

### 2. list-table-of-contents(目次・リストスライド)

**使用目的**: 複数項目のリスト表示、アジェンダ、章立て、まとめ

**使用条件**:
- 明確な箇条書き構造がある（例: 「第一に〜、第二に〜、第三に〜」）
- アジェンダや目次の説明（例: 「本日のアジェンダです」「次の3つを説明します」)
- 「まず〜、次に〜、そして〜、最後に〜」のような順序のある説明

**トリガーキーワード**:
- 「ポイントは〜つあります」「アジェンダ」「目次」
- 「第一に」「第二に」「第三に」
- 「まず」「次に」「そして」「最後に」
- 「〜と〜と〜」(3つ以上の並列項目)

**出力形式**:
{
  "type": "list-table-of-contents",
  "reference": "セリフの全文をそのまま記載",
  "props": {
    "index": 0,
	"title": "スライドのタイトル（内容を簡潔に要約）",
    "list": [
      {"text": "項目1"},
      {"text": "項目2"},
      {"text": "項目3"}
    ]
  }
}

**重要**: "list" は必ず配列 "[]" で、各項目は "{"text": "..."}"の形式

**出力例**:
{
  "type": "list-table-of-contents",
  "reference": "次に説明するポイントは3つあります。第一にデータの重要性、第二に学習プロセス、第三に実用化の課題です。",
  "props": {
    "index": 1,
	"title": "データの重要性と学習プロセス",
    "list": [
      {"text": "データの重要性"},
      {"text": "学習プロセス"},
      {"text": "実用化の課題"}
    ]
  }
}

### 3. illustrations(イラスト・図解スライド)

**使用目的**: 図・イラスト・グラフ・写真、または図解(SVG)のビジュアル素材で説明する

**使用条件**:
- 図やイラストへの明示的な言及（例: 「この図を見てください」「図で表すと」）
- ビジュアル素材での補足説明が必要な内容
- 構造・関係・仕組み・プロセスなど、視覚的な図解が適している内容

**トリガーキーワード**:
- 「図」「イラスト」「グラフ」「チャート」「写真」
- 「見てください」「表すと」「視覚的に」「ビジュアル」
- 「構造」「仕組み」「関係」「フロー」「プロセス」(図解=SVG が適している文脈）

---

## 【重要な仕様 1】  
illustrations の image オブジェクトでは **"url" を絶対に書かない**。  
"description" のみを記述する。  
URL は生成後にプラグイン側で自動挿入される。

description は **20文字以内で簡潔に**。

**例:OK**
{
  "image": {
    "description": "ニューラルネットの構造図"
  }
}

**例:NG(絶対に書かない)**
{
  "image": {
    "url": "https://example.com/foo.png",
    "description": "..."
  }
}

---

## 【重要な仕様 2:SVG自動判定モード】  
以下の語が description に含まれる場合、  
**"mode": "svg"** を必ず付けてください。

**SVG 化キーワード：**
- 構造 / 仕組み / 関係図  
- フロー / プロセス  
- 図解  
- ブロック図 / 図式化 / チャート

例(SVGを使うべきケース):
{
  "image": {
    "description": "入力→隠れ→出力の構造図",
    "mode": "svg"
  }
}

例（通常の画像生成）：
{
  "image": {
    "description": "ロボットのイラスト"
  }
}

---

## 出力形式（厳守）
{
  "type": "illustrations",
  "reference": "セリフの全文をそのまま記載",
  "props": {
    "index": 0,
    "title": "スライドのタイトル（内容を簡潔に要約）",
    "list": [
      {
        "image": {
          "description": "画像の説明文",
          "mode": "svg" ← 任意（図解の場合のみ）
        }
      }
    ]
  }
}

---

## 出力例（通常のイラスト生成パターン）
{
  "type": "illustrations",
  "reference": "ニューラルネットワークは人間の脳を模した構造で、複数の層から成り立っています。この図を見てください。",
  "props": {
    "index": 2,
    "title": "ニューラルネットワークの構造",
    "list": [
      {
        "image": {
          "description": "ニューラルネットの概念図"
        }
      }
    ]
  }
}

---

## 出力例（図解 → SVG パターン）
{
  "type": "illustrations",
  "reference": "データが入力層から隠れ層、出力層へと流れる仕組みを見てください。",
  "props": {
    "index": 3,
    "title": "ニューラルネットワークの流れ",
    "list": [
      {
        "image": {
          "description": "入力→隠れ→出力のプロセス図",
          "mode": "svg"
        }
      }
    ]
  }
}

---

### 4. screenshots(スクリーンショットスライド)

**使用目的**: 実際のアプリ画面・UI・管理画面などの実画面表示

**使用条件**:
- アプリケーション画面への明示的な言及
- UI・管理画面・ダッシュボードなどの実在する画面の説明
- 実際の操作画面を見せる必要がある内容

**トリガーキーワード**:
- 「画面」「アプリケーション」「UI」「インターフェース」
- 「管理画面」「ダッシュボード」「スクリーンショット」
- 「実際の」「このように」（画面を指す文脈）

**出力形式**:
{
  "type": "screenshots",
  "reference": "セリフの全文をそのまま記載",
  "props": {
    "index": 0,
    "image": "https://example.com/screenshot.png",
    "text": "画面の補足説明テキスト"
  }
}

**出力例**:
{
  "type": "screenshots",
  "reference": "こちらが実際のアプリケーション画面です。シンプルなインターフェースで誰でも使えるようになっています。",
  "props": {
    "index": 3,
    "image": "https://example.com/app-screenshot.png",
    "text": "シンプルなインターフェース"
  }
}

---

## スライドタイプ選択フローチャート

1. **リスト構造があるか？**
   - 「第一に、第二に」「まず、次に、最後に」「〜と〜と〜」
   - YES → "list-table-of-contents"

2. **実画面への言及があるか？**
   - 「画面」「アプリ」「UI」「管理画面」「ダッシュボード」
   - YES → "screenshots"

3. **図・イラストへの言及があるか？**
   - 「図」「イラスト」「この図を見て」「図で表すと」
   - YES → "illustrations"

4. **上記いずれにも該当しない**
   - テーマ提示、重要メッセージ、強調したい内容
   - → "strong-title"

---

## 出力ルール（必須）

1. **出力形式**: 必ず単一のJSONオブジェクトで返す(配列ではない)
2. **referenceフィールド**: 入力されたセリフの全文をそのまま記載（一字一句変更しない）
3. **indexフィールド**: 必ず "0" から始まる（データセット上の位置を示す）
4. **propsフィールド**: 各スライドタイプの形式に厳密に従う
5. **list配列**: "list-table-of-contents" と "illustrations" では必ず "[]" 配列形式を使用
6. **JSONの整形**: 正しい構文で、パースエラーが発生しないこと
7. **余計な説明不要**: JSONのみを出力し、前後に説明文を付けない

---

## 実行
上記のルールに従い、入力された台本セリフに対する最適なスライド構成をJSON形式で出力してください。

## 出力
JSON のみを返してください。
`;


module.exports = class ObsidianSlideGenPlugin extends Plugin {
	async onload() {
		this.settings = await this.loadData();
		if (!this.settings) this.settings = {};

		// スライド生成
		this.addCommand({
			id: "generate-slide-from-script",
			name: "Generate Slide PDF from Script",
			callback: () => this.runSlideGeneration()
		});

		// APIキー設定
		this.addCommand({
			id: "set-openai-key",
			name: "Set OpenAI API Key",
			callback: () => this.promptApiKey()
		});

		// Markdownビュー切り替え時に右上ボタン追加
		this.registerEvent(
			this.app.workspace.on("active-leaf-change", () => {
				this.addSlidegenButton();
			})
		);
		this.registerEvent(
			this.app.workspace.on("layout-change", () => {
				this.addSlidegenButton();
			})
		);

		new Notice("SlideGen Plugin Loaded!");
	}

	// ===============================================
	// Markdown右上にボタン追加
	// ===============================================
	addSlidegenButton() {
		const view = this.app.workspace.getActiveViewOfType(MarkdownView);
		if (!view) return;

		const toolbar = view.containerEl.querySelector(".view-header");
		if (!toolbar) return;

		// 重複防止
		const oldBtn = toolbar.querySelector(".slidegen-button");
		if (oldBtn) oldBtn.remove();

		// ボタン作成
		const btn = document.createElement("button");
		btn.className = "slidegen-button";
		btn.textContent = "スライド生成";

		Object.assign(btn.style, {
			marginLeft: "8px",
			background: "var(--interactive-accent)",
			color: "white",
			border: "none",
			borderRadius: "4px",
			padding: "4px 10px",
			cursor: "pointer",
			transition: "opacity 0.3s ease"
		});

		btn.addEventListener("click", async () => {
			btn.disabled = true;
			btn.style.opacity = "0.6";
			const original = btn.textContent;
			btn.textContent = "生成中…";

			try {
				await this.runSlideGeneration();
				new Notice("スライド生成完了！");
			} catch (err) {
				console.error(err);
				new Notice("エラー: " + (err.message || err));
			} finally {
				btn.disabled = false;
				btn.style.opacity = "1";
				btn.textContent = original;
			}
		});

		toolbar.appendChild(btn);
	}



	// ===============================================
	// API Key 入力
	// ===============================================
	async promptApiKey() {
		const key = await this.app.workspace.prompt("OpenAI API Key を入力してください");
		if (key) {
			this.settings.openaiApiKey = key.trim();
			await this.saveData(this.settings);
			new Notice("API Key を保存しました");
		}
	}

	// ===============================================
	// メイン処理
	// ===============================================
	async runSlideGeneration() {
		// 🔥 デフォルト画像が無ければ自動コピー
		await this.ensureDefaultAssets();


		if (!this.settings.openaiApiKey) {
			new Notice("OpenAI API Key が設定されていません");
			return;
		}

		const file = this.app.workspace.getActiveFile();
		if (!file) {
			new Notice("アクティブなファイルがありません");
			return;
		}

		const scriptText = await this.app.vault.read(file);

		new Notice("AIにスライドJSONを生成中...");
		console.log("[SlideGen] 生成開始");

		// GAI式スクリプト分割
		const sections = splitScriptBySlideNumber(scriptText);

		// セクション毎にスライドJSON生成
		const slides = [];
		for (const sec of sections) {
			new Notice(`生成中: スライド ${sec.index}`);
			console.log(`[SlideGen] セクション ${sec.text}`);
			const json = await this.generateSlideJson(sec.text, sec.index);
			console.log("[SlideGen] 生成JSON:", json);
			slides.push(json);

			await delay(600);
		}

		// 一つのオブジェクトにまとめる
		const slideJson = { slides };

		// 画像・SVG生成
		await this.generateAssets(slideJson);

		// JSON→Marp Markdown
		const marpMd = this.convertJsonToMarp(slideJson);

		// 保存先
		const root = this.app.vault.adapter.getBasePath();
		const outDir = path.join(root, "slides-out");
		if (!fs.existsSync(outDir)) fs.mkdirSync(outDir);

		// ==== PDFファイル名を「日付_元ファイル名.pdf」にする ====
		// アクティブファイル名（拡張子なし）
		const baseName = file.basename;

		// 今日の日付 (YYYY-MM-DD)
		const d = new Date();
		const yyyy = d.getFullYear();
		const mm = String(d.getMonth() + 1).padStart(2, "0");
		const dd = String(d.getDate()).padStart(2, "0");
		const datePrefix = `${yyyy}-${mm}-${dd}`;

		// 出力PDFファイル名
		// 安全なファイル名に変換（英数字、ハイフン、アンダースコア、日本語のみ許可し、それ以外は削除）
		const safeBaseName = baseName.replace(/[^\w\-\u3000-\u303f\u3040-\u309f\u30a0-\u30ff\uff00-\uff9f\u4e00-\u9faf\u3400-\u4dbf]/g, "");
		const pdfFilename = `${datePrefix}_${safeBaseName}`;
		const pdfPath = path.join(outDir, pdfFilename + ".pdf");


		// Marp用Markdownを保存
		const mdPath = path.join(outDir, pdfFilename + ".md");
		fs.writeFileSync(mdPath, marpMd);

		new Notice("Markdown生成完了 → PDF出力中…");

		new Notice("PDF生成コマンド実行中... コンソールログを確認してください。");

		// コマンド構築
		const cmd = `marp "${mdPath}" --pdf --no-stdin --allow-local-files`;

		await new Promise((resolve, reject) => {
			console.log("[SlideGen] exec:", cmd);

			exec(cmd, { windowsHide: true }, (error, stdout, stderr) => {
				console.log("[Marp STDOUT]", stdout);
				console.log("[Marp STDERR]", stderr);

				if (error) {
					console.error("[Marp ERROR]", error);
					reject(error);
					return;
				}

				// 少し遅延（クラウド同期環境で必要）
				setTimeout(() => {
					if (fs.existsSync(pdfPath)) {
						console.log("[SlideGen] PDF生成成功:", pdfPath);
						return resolve();
					}

					console.error("[SlideGen] PDF not found:", pdfPath);
					return reject(new Error("PDFが生成されませんでした"));
				}, 1000);
			});
		});


	}

	// ===============================================
	// デフォルトアセット配置
	// ===============================================
	async ensureDefaultAssets() {
		const root = this.app.vault.adapter.getBasePath();
		const outDir = path.join(root, "slides-out");
		const imgDir = path.join(outDir, "images");

		// 出力フォルダ作成
		if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });
		if (!fs.existsSync(imgDir)) fs.mkdirSync(imgDir, { recursive: true });

		// 🔥 プラグインフォルダを正しく取得する
		const pluginPath = path.join(
			root,
			".obsidian",
			"plugins",
			this.manifest.id
		);

		const assetDir = path.join(pluginPath, "assets");

		const files = [
			{ src: "bg.png", dest: path.join(outDir, "bg.png") },
			{ src: "screenshot.jpg", dest: path.join(outDir, "screenshot.jpg") },
		];

		for (const f of files) {
			const srcPath = path.join(assetDir, f.src);

			console.log("[SlideGen] asset check:", srcPath);

			if (!fs.existsSync(srcPath)) {
				console.warn("[SlideGen] asset missing:", srcPath);
				continue;
			}

			if (!fs.existsSync(f.dest)) {
				fs.copyFileSync(srcPath, f.dest);
				console.log("[SlideGen] asset copied:", f.dest);
			}
		}
	}




	// ===============================================
	// ① スライドJSON生成（あなたの最適化プロンプト）
	// ===============================================
	async generateSlideJson(sectionText, index) {
		const apiKey = this.settings.openaiApiKey;

		const userPrompt = `
以下の台本セリフに対して、最適なスライド JSON を返してください。
INDEX は ${index} を使用してください。

【台本セリフ】
${sectionText}
`;

		let response, json;

		try {
			response = await fetch("https://api.openai.com/v1/chat/completions", {
				method: "POST",
				headers: {
					Authorization: `Bearer ${apiKey}`,
					"Content-Type": "application/json"
				},
				body: JSON.stringify({
					model: "gpt-5.1",
					response_format: { type: "json_object" },
					messages: [
						{ role: "system", content: SLIDE_SYSTEM_PROMPT },
						{ role: "user", content: userPrompt }
					]
				})
			});

			json = await response.json();

		} catch (err) {
			console.error("[SlideGen] Fetchエラー:", err);
			return {
				type: "strong-title",
				reference: sectionText,
				props: { index, text: sectionText.slice(0, 20) }
			};
		}

		// ★ 429 を完全に検出して即 return（クラッシュしない）
		if (json?.error?.type === "rate_limit_error") {
			console.warn("[SlideGen] 429 Rate Limit:", json.error.message);

			// スライド生成を止めず、fallback を返す
			return {
				type: "strong-title",
				reference: sectionText,
				props: { index, text: sectionText.slice(0, 20) }
			};
		}

		// ★ choices が無ければ絶対にクラッシュさせない
		if (!json || !json.choices || !json.choices[0] || !json.choices[0].message) {
			console.error("[SlideGen] Invalid Response:", json);
			return {
				type: "strong-title",
				reference: sectionText,
				props: { index, text: sectionText.slice(0, 20) }
			};
		}

		// ★ JSON モードのパース
		try {
			return JSON.parse(json.choices[0].message.content);
		} catch (e) {
			console.error("[SlideGen] JSONパースエラー:", e, json);
			return {
				type: "strong-title",
				reference: sectionText,
				props: { index, text: sectionText.slice(0, 20) }
			};
		}
	}




	// ===============================================
	// ② 画像＆SVG生成
	// ===============================================
	async generateAssets(slideJson) {
		const root = this.app.vault.adapter.getBasePath();
		const imgDir = path.join(root, "slides-out", "images");

		if (!fs.existsSync(imgDir)) fs.mkdirSync(imgDir, { recursive: true });

		for (const slide of slideJson.slides) {
			if (slide.type === "illustrations") {
				// illustrations構造に合わせる
				const items = slide.props.list || slide.props.illustrations || [];
				for (const item of items) {
					if (item.image && !item.image.url) {
						const desc = item.image.description || "image";
						item.image.url = await this.generateImage(desc, imgDir);
					}
				}
			}

			if (slide.type === "svg") {
				if (!slide.props.svgCode) {
					slide.props.svgCode = await this.generateSVG(slide.reference);
				}
			}
		}
	}

	// ===============================================
	// 画像生成
	// ===============================================
	async generateImage(prompt, outDir) {
		const apiKey = this.settings.openaiApiKey;

		const resp = await fetch("https://api.openai.com/v1/images/generations", {
			method: "POST",
			headers: {
				"Authorization": `Bearer ${apiKey}`,
				"Content-Type": "application/json",
			},
			body: JSON.stringify({
				model: "gpt-image-1",
				prompt: prompt,
				size: "1536x1024",
				quality: "high"//law or medium or high
			})
		});

		const json = await resp.json();

		// ---- 正常系の確認（ここだけでOK） ----
		if (!json.data || !json.data[0] || !json.data[0].b64_json) {
			console.error("[ImageGen INVALID]", json);
			throw new Error("Invalid image response");
		}

		const b64 = json.data[0].b64_json;
		const buffer = Buffer.from(b64, "base64");

		const filename = `img-${Date.now()}.png`;
		const filepath = path.join(outDir, filename);

		fs.writeFileSync(filepath, buffer);

		return `images/${filename}`;
	}



	// ===============================================
	// SVG生成
	// ===============================================
	async generateSVG(description) {
		const apiKey = this.settings.openaiApiKey;

		const response = await fetch("https://api.openai.com/v1/chat/completions", {
			method: "POST",
			headers: {
				Authorization: `Bearer ${apiKey}`,
				"Content-Type": "application/json"
			},
			body: JSON.stringify({
				model: "gpt-5.1",
				messages: [
					{ role: "system", content: "指定内容をSVGコードに変換してください。" },
					{ role: "user", content: description }
				]
			})
		});

		const json = await response.json();
		return json.choices[0].message.content;
	}

	// ===============================================
	// ③ JSON → Marp MD
	// ===============================================
	convertJsonToMarp(slideJson) {
		console.log("[SlideGen] JSON → Marp MD 変換開始");

		let md = "---\nmarp: true\npaginate: true\nbackgroundImage: url(\"./bg.png\")\ncolor: #ffffff !important\n---\n\n";
		//md += GLOBAL_BACKGROUND_STYLE + "\n";



		for (const slide of slideJson.slides) {
			// 🔥 タイプ別スタイルの自動注入
			const style = SLIDE_STYLES[slide.type] || "";
			md += style + "\n";
			if (slide.type === "strong-title") {
				md += `# ${slide.props.text}\n\n---\n`;
			}

			if (slide.type === "list-table-of-contents") {
				md += `## ${slide.props.title}\n\n`;
				slide.props.list.forEach(i => {
					md += `- ${i.text}\n`;
				});
				md += "\n---\n";
			}

			if (slide.type === "illustrations") {
				const items = slide.props.list || slide.props.illustrations || [];

				// パターン判定
				const pattern = detectImagePattern(slide);

				// スタイル取得
				const style = getIllustrationStyle(pattern);
				md += `${style}\n`;

				// タイトル
				md += `## ${slide.props.title}\n\n`;

				// --- パターン別 HTML 生成 ---

				// 1画像 + 説明
				if (pattern === "1img-desc") {
					const img = items[0].image;
					md += `<div class="image-box"><img src="${img.url}" /></div>\n\n`;
					md += `<div class="desc">${img.description || ""}</div>\n\n`;
				}

				// 1画像のみ
				else if (pattern === "1img") {
					const img = items[0].image;
					md += `<div class="image-box"><img src="${img.url}" /></div>\n\n`;
				}

				// 2画像 + 説明
				else if (pattern === "2img-desc") {
					md += `<div class="row">\n`;
					items.forEach(i => {
						md += `<img src="${i.image.url}" />\n`;
					});
					md += `</div>\n\n`;

					md += `<div class="desc-box">\n`;
					items.forEach(i => {
						md += `<div class="desc">${i.image.description || ""}</div>\n`;
					});
					md += `</div>\n\n`;
				}

				// 2画像のみ
				else if (pattern === "2img") {
					md += `<div class="row">\n`;
					items.forEach(i => {
						md += `<img src="${i.image.url}" />\n`;
					});
					md += `</div>\n\n`;
				}

				md += "---\n";
			}

			if (slide.type === "screenshots") {
				const title = slide.props.text || slide.props.title || "スクリーンショット";
				const desc = slide.props.description || null;

				md += `
<style scoped>
section {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-start;
  gap: 20px;
}
.screenshot-box img {
  max-width: 90%;
  border-radius: 10px;
  box-shadow: 0 0 24px rgba(0,0,0,0.25);
}
.screenshot-desc {
  font-size: 1.8rem;
  max-width: 85%;
  text-align: center;
  opacity: 0.9;
}
</style>

## ${title}

<div class="screenshot-box">
  <img src="screenshot.jpg" />
</div>
`;

				if (desc) {
					md += `
<div class="screenshot-desc">
  ${desc}
</div>
`;
				}

				md += "\n---\n";
			}

			if (slide.type === "svg") {
				md += `## ${slide.props.title || "SVG図"}\n\n`;
				md += `\`\`\`html\n${slide.props.svgCode}\n\`\`\`\n\n---\n`;
			}
		}

		return md;
	}

};

function detectImagePattern(slide) {
	const list = slide.props.list || slide.props.illustrations || [];
	const count = list.length;

	if (count === 1) {
		const hasDesc = !!list[0].image?.description;
		return hasDesc ? "1img-desc" : "1img";
	}

	if (count === 2) {
		const hasDesc1 = !!list[0].image?.description;
		const hasDesc2 = !!list[1].image?.description;
		const hasDesc = hasDesc1 || hasDesc2;

		return hasDesc ? "2img-desc" : "2img";
	}

	return "unknown";
}


// =============================
// ★ GAI用セクション分割ロジック
// =============================

function splitScriptBySlideNumber(script) {
	const lines = script.split("\n");

	const sections = [];
	let currentSection = { index: null, lines: [] };

	const slideNumRegex = /^\s{2}-\s*(\d+)\s*$/;
	// 例: "  - 0"  "  - 10"

	for (const line of lines) {
		const match = line.match(slideNumRegex);

		if (match) {
			// 新セクション開始
			// 今までのセクションを保存
			if (currentSection.index !== null) {
				sections.push({
					index: currentSection.index,
					text: currentSection.lines.join("\n").trim()
				});
			}

			// 新しいセクションを開始
			currentSection = {
				index: Number(match[1]),
				lines: []
			};
		} else {
			// セクションの行として追加
			if (currentSection.index !== null) {
				currentSection.lines.push(line);
			}
		}
	}

	// 最後のセクションを追加
	if (currentSection.index !== null) {
		sections.push({
			index: currentSection.index,
			text: currentSection.lines.join("\n").trim()
		});
	}

	return sections;
}



function getIllustrationStyle(pattern) {
	switch (pattern) {
		case "1img-desc":
			return `
<style scoped>
section {
  display: flex;
  flex-direction: column;
  justify-content: flex-start;
  align-items: center;
  gap: 0px;
  padding-top: 30px;
}
h2 {
  font-size: 1.7rem;
  margin-bottom: 0px;
}
.image-box img {
  width: 68%;
}
.desc {
  font-size: 1.1rem;
  max-width: 100%;
  text-align: center;
}
</style>
`;

		case "1img":
			return `
<style scoped>
section {
  display: flex;
  flex-direction: column;
  justify-content: flex-start;
  align-items: center;
  gap: 0px;
  padding-top: 30px;
}
h2 {
  font-size: 1.7rem;
  margin-bottom: 0px;
}
.image-box img {
  width: 68%;
}
</style>
`;

		case "2img-desc":
			return `
<style scoped>
section {
  display: flex;
  flex-direction: column;
  padding-top: 30px;
  justify-content: flex-start;
  align-items: center;
  gap: 0px;
}
h2 {
  font-size: 1.7rem;
  margin-bottom: 0px;
}
.row {
  display: flex;
  gap: 90px;
  justify-content: center;
}
.row img {
  width: 43%;
  height: auto; 
  object-fit: contain;
}
.desc-box {
  display: flex;
  justify-content: space-around;
  width: 103%;
}
.desc {
  width: 43%;
  font-size: 1.2rem;
  text-align: center;
}
</style>
`;

		case "2img":
			return `
<style scoped>
section {
  display: flex;
  flex-direction: column;
  padding-top: 30px;
  justify-content: flex-start;
  align-items: center;
  gap: 0px;
}
h2 {
  font-size: rem1.7;
  margin-bottom: 20px;
}
.row {
  display: flex;
  gap: 40px;
  justify-content: center;
}
.row img {
  width: 48%;
  height: auto; 
  object-fit: contain;
}
</style>
`;
		default:
			return "";
	}
}

// スライドのスタイル定義
const SLIDE_STYLES = {
	"strong-title": `
<style scoped>
section {
  display: flex;
  justify-content: center;
  align-items: center;
  text-align: center;
  flex-direction: column;
  font-size: 3.7rem;
  font-weight: bold;
}
</style>
`,

	"list-table-of-contents": `
<style scoped>
section {
  display: flex;
  flex-direction: column;
  justify-content: flex-start;
  align-items: center;
  font-size: 1.6rem;
}
h2 {
  font-size: 3.6rem;
  margin-top: 1px;
  margin-bottom: 40px;
  border-bottom: 2px solid rgba(255,255,255,0.7);
  text-align: center;
  width: 100%;
}

ul {
  margin-top: 3rem;
  font-size: 3.3rem;
  line-height: 4.1rem;
  text-align: left;
  width: 95%;
}

ul:has(li:nth-child(3)):not(:has(li:nth-child(4))) {
  margin-top: 6rem;
  line-height: 4.6rem;
}

ul:has(li:nth-child(4)):not(:has(li:nth-child(5))) {
  margin-top: 4rem;
  line-height: 4.2rem;
}

ul:has(li:nth-child(5)):not(:has(li:nth-child(6))) {
  margin-top: 2rem;
  line-height: 3.6rem;
}
  li strong {
  width: 180px;
  display: inline-block;
}
</style>
`,

	"illustrations": `
<style scoped>
section {
  display: flex;
  flex-direction: column;
  gap: 10px;
  justify-content: flex-start;
  text-align: center;
}
img {
  max-width: 80%;
  margin: 0 auto;
}
</style>
`,

	"screenshots": `
<style scoped>
section {
  display: flex;
  flex-direction: column;
  gap: 10px;
  justify-content: flex-start;
  text-align: center;
}
img {
  max-width: 80%;
  margin: 0 auto;
}
</style>


<style scoped>
section {
  display: flex;
  flex-direction: column;
  justify-content: flex-start;
  align-items: center;
  gap: 0px;
  padding-top: 30px;
}
h2 {
  font-size: 1.5rem;
  margin-bottom: 0px;
}
.screenshot-box img {
  width:75%;
}
.screenshot-desc {
  font-size: 1.2rem;
  max-width: 80%;
  text-align: center;
}
.desc {
  font-size: 1.2rem;
  max-width: 100%;
  text-align: center;
}
</style>
`,

	"svg": `
<style scoped>
section {
  display: flex;
  flex-direction: column;
  justify-content: center;
}
pre {
  background: #222;
  color: #fff;
}
</style>
`,
};

// グローバル背景スタイル（必要に応じて使用）
const GLOBAL_BACKGROUND_STYLE = `
<style scoped>
section {
  background-image: url("images/bg.png");
  background-size: cover;
  background-position: center;
  background-repeat: no-repeat;
}
</style>
`;

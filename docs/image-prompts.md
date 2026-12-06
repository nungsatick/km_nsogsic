# รายการภาพสำหรับ GSIC Knowledge Hub (สำหรับให้ GPT สร้าง)

ภาพทุกจุดที่เป็นกรอบเส้นประใน mockup (https://claude.ai/artifact/3XSSkejCdZvZPbRYFy74tk) พร้อม prompt ขนาด และชื่อไฟล์
prompt เขียนเป็นภาษาอังกฤษเพราะ GPT สร้างภาพได้ตรงกว่า ทุก prompt คัดลอกไปวางได้ทันที

## หลักร่วมทุกภาพ

- **ห้ามมีตัวอักษรในภาพ** GPT ยังเขียนภาษาไทยในภาพได้ไม่ถูกต้อง ข้อความทั้งหมดใส่ด้วยโค้ดบนหน้าเว็บ
- **โทนสีตามธีม FolioOne:** พื้นน้ำเงินเข้ม `#101A20`, สีหลัก `#1387C1`, ฟ้าอ่อน `#4DB3E6`, สีเน้นทอง `#E0A84A`
- **ขนาดตอนสั่ง GPT:** ใช้ 1 ใน 3 ขนาดที่ GPT สร้างได้ (1024×1024, 1536×1024, 1024×1536) แล้วครอปหรือย่อเป็น "ขนาดใช้งาน" ภายหลัง
- **ไฟล์:** ภาพทั่วไปเป็น WebP คุณภาพ 80, ภาพพื้นหลังโปร่งใสเป็น PNG ย่อด้วยเครื่องมืออย่าง Squoosh ให้ภาพปกไม่เกิน 200 KB
- **ที่เก็บในโปรเจกต์:** `public/images/` ตามโฟลเดอร์ที่ระบุในแต่ละหัวข้อ
- **ภาพคนจริง:** ภาพผู้เชี่ยวชาญต้องเป็นรูปถ่ายจริงที่เจ้าตัวยินยอม ห้ามใช้ AI สร้างหน้าคนแทนบุคคลจริง ใช้ภาพ avatar มาตรฐานด้านล่างเมื่อยังไม่มีรูป

### ส่วนสไตล์ที่ใส่ไว้ในทุก prompt แล้ว

```
Flat vector illustration with subtle depth, deep navy background (#101A20), primary blue (#1387C1) and light cyan-blue (#4DB3E6) highlights, small amber accents (#E0A84A), thin glowing lines, clean geometric shapes, calm professional mood of a government data agency, generous negative space, no text, no letters, no numbers, no logos, no watermark.
```

---

## สรุปทั้งหมด

| # | ชื่อไฟล์ | ใช้ที่ | สั่ง GPT | ขนาดใช้งาน | ความจำเป็น |
|---|---|---|---|---|---|
| 1–13 | `covers/cover-<ประเภท>.webp` | ภาพปกความรู้ตามประเภท (หน้าแรก การ์ดมือถือ ผลค้นหา) | 1536×1024 | 1200×900 (ครอปเป็น 1:1 ได้) | จำเป็น |
| 14 | `illustrations/hero-knowledge-network.webp` | หน้าแรก แทนฉาก three.js เมื่อเครื่องไม่รองรับ WebGL | 1024×1024 | 1200×1100 | จำเป็น |
| 15 | `illustrations/login-illustration.webp` | หน้าเข้าสู่ระบบ ฝั่งซ้าย | 1024×1536 | 960×1200 (4:5) | จำเป็น |
| 16 | `illustrations/activate-2fa-phone.png` | หน้า activate ขั้นสแกน QR | 1024×1024 โปร่งใส | 480×480 | แนะนำ |
| 17 | `avatars/avatar-default.png` | ผู้เชี่ยวชาญ/ผู้ใช้ที่ยังไม่มีรูป | 1024×1024 โปร่งใส | 256×256 | จำเป็น |
| 18 | `brand/og-background.webp` | ภาพตัวอย่างเมื่อแชร์ลิงก์ใน Teams / LINE | 1536×1024 | 1200×630 | จำเป็น |
| 19 | `empty/empty-search.png` | ค้นแล้วไม่พบผล | 1024×1024 โปร่งใส | 480×480 | แนะนำ |
| 20 | `empty/empty-tasks.png` | งานของฉันว่าง | 1024×1024 โปร่งใส | 480×480 | แนะนำ |
| 21 | `empty/empty-notifications.png` | ไม่มีแจ้งเตือน | 1024×1024 โปร่งใส | 480×480 | แนะนำ |
| 22 | `empty/error-404.png` | ไม่พบหน้า / ลิงก์เสีย | 1024×1024 โปร่งใส | 560×560 | แนะนำ |
| 23 | `empty/error-500.png` | ระบบขัดข้อง | 1024×1024 โปร่งใส | 560×560 | แนะนำ |
| 24 | `brand/logo-concept.png` | แนวคิดโลโก้ (ต้องวาดใหม่เป็น SVG) | 1024×1024 | — | ทางเลือก |

**ไม่ต้องสร้างด้วย GPT**
- แผนผังขั้นตอนในหน้าความรู้: ใช้บล็อก Mermaid ในตัวแก้ไขแทน เพราะต้องมีข้อความภาษาไทยที่ถูกต้องและแก้ไขได้
- ภาพหน้าจอในเนื้อหา และภาพตัวอย่างของลิงก์ภายนอก (og:image): ผู้เขียนอัปโหลดเอง หรือระบบดึงจากเว็บต้นทาง
- favicon และไอคอนแอป: สร้างจากโลโก้ SVG ฉบับจริง (32×32, 180×180, 192×192, 512×512)
- ไอคอนหมวดความรู้: ใช้ไอคอนเส้น SVG ในโค้ดตาม mockup

---

## 1. ภาพปกความรู้ตามประเภท (13 ภาพ)

ใช้เป็นภาพปกตั้งต้นเมื่อผู้เขียนไม่ได้ใส่ภาพเอง
- **โฟลเดอร์:** `public/images/covers/`
- **สั่ง GPT:** 1536×1024
- **ขนาดใช้งาน:** ครอปเป็น 1200×900 (4:3) สำหรับการ์ด desktop
- **ภาพเดียวกันใช้กับการ์ดมือถือ:** ครอปตรงกลางเป็น 1:1 ได้ เพราะทุก prompt กำหนดให้วัตถุอยู่กลางภาพ

### 1.1 `cover-sop.webp` คู่มือปฏิบัติงาน
```
Flat vector illustration with subtle depth, deep navy background (#101A20), primary blue (#1387C1) and light cyan-blue (#4DB3E6) highlights, small amber accents (#E0A84A), thin glowing lines, clean geometric shapes, calm professional mood of a government data agency, generous negative space, no text, no letters, no numbers, no logos, no watermark. Subject: four connected step cards flowing in a gentle zigzag from top-left to bottom-right, each card with a small check mark, a gear and a clipboard beside the last card. Keep the main subject inside the central 60% of the frame. Landscape 3:2.
```

### 1.2 `cover-aar.webp` ถอดบทเรียน
```
Flat vector illustration with subtle depth, deep navy background (#101A20), primary blue (#1387C1) and light cyan-blue (#4DB3E6) highlights, small amber accents (#E0A84A), thin glowing lines, clean geometric shapes, calm professional mood of a government data agency, generous negative space, no text, no letters, no numbers, no logos, no watermark. Subject: a circular arrow looping around a glowing amber lightbulb, with a magnifying glass examining a short horizontal timeline of dots, representing reflection and lessons learned. Keep the main subject inside the central 60% of the frame. Landscape 3:2.
```

### 1.3 `cover-best-practice.webp` แนวปฏิบัติที่ดี
```
Flat vector illustration with subtle depth, deep navy background (#101A20), primary blue (#1387C1) and light cyan-blue (#4DB3E6) highlights, small amber accents (#E0A84A), thin glowing lines, clean geometric shapes, calm professional mood of a government data agency, generous negative space, no text, no letters, no numbers, no logos, no watermark. Subject: an amber star badge on a simple pedestal, surrounded by three rising blue bar charts and a small upward arrow. Keep the main subject inside the central 60% of the frame. Landscape 3:2.
```

### 1.4 `cover-howto.webp` How-to / เคล็ดลับ
```
Flat vector illustration with subtle depth, deep navy background (#101A20), primary blue (#1387C1) and light cyan-blue (#4DB3E6) highlights, small amber accents (#E0A84A), thin glowing lines, clean geometric shapes, calm professional mood of a government data agency, generous negative space, no text, no letters, no numbers, no logos, no watermark. Subject: an abstract computer window with a highlighted button and a pointer cursor clicking it, a dotted path with three small circles leading to the button. Keep the main subject inside the central 60% of the frame. Landscape 3:2.
```

### 1.5 `cover-data-recipe.webp` สูตรข้อมูล
```
Flat vector illustration with subtle depth, deep navy background (#101A20), primary blue (#1387C1) and light cyan-blue (#4DB3E6) highlights, small amber accents (#E0A84A), thin glowing lines, clean geometric shapes, calm professional mood of a government data agency, generous negative space, no text, no letters, no numbers, no logos, no watermark. Subject: three stacked database cylinders on the left feeding glowing lines into a small code window with curly-bracket shapes in the middle, which outputs a clean table grid on the right. Keep the main subject inside the central 60% of the frame. Landscape 3:2.
```

### 1.6 `cover-faq.webp` ถาม-ตอบ
```
Flat vector illustration with subtle depth, deep navy background (#101A20), primary blue (#1387C1) and light cyan-blue (#4DB3E6) highlights, small amber accents (#E0A84A), thin glowing lines, clean geometric shapes, calm professional mood of a government data agency, generous negative space, no text, no letters, no numbers, no logos, no watermark. Subject: two overlapping speech bubbles, the left one blue containing a question-mark symbol, the right one lighter containing a check-mark symbol. Keep the main subject inside the central 60% of the frame. Landscape 3:2.
```

### 1.7 `cover-glossary.webp` อภิธานศัพท์
```
Flat vector illustration with subtle depth, deep navy background (#101A20), primary blue (#1387C1) and light cyan-blue (#4DB3E6) highlights, small amber accents (#E0A84A), thin glowing lines, clean geometric shapes, calm professional mood of a government data agency, generous negative space, no text, no letters, no numbers, no logos, no watermark. Subject: an open book with small tag shapes floating above its pages, the tags linked to each other by thin lines like a small network. Keep the main subject inside the central 60% of the frame. Landscape 3:2.
```

### 1.8 `cover-expert.webp` องค์ความรู้ผู้เชี่ยวชาญ
```
Flat vector illustration with subtle depth, deep navy background (#101A20), primary blue (#1387C1) and light cyan-blue (#4DB3E6) highlights, small amber accents (#E0A84A), thin glowing lines, clean geometric shapes, calm professional mood of a government data agency, generous negative space, no text, no letters, no numbers, no logos, no watermark. Subject: a side-profile silhouette of a head with no facial details, a glowing network of nodes inside, next to a studio microphone and a video frame with sound waves. Keep the main subject inside the central 60% of the frame. Landscape 3:2.
```

### 1.9 `cover-cop.webp` บันทึกชุมชนนักปฏิบัติ
```
Flat vector illustration with subtle depth, deep navy background (#101A20), primary blue (#1387C1) and light cyan-blue (#4DB3E6) highlights, small amber accents (#E0A84A), thin glowing lines, clean geometric shapes, calm professional mood of a government data agency, generous negative space, no text, no letters, no numbers, no logos, no watermark. Subject: a round table seen from above with six simple circular seat markers in different blue tones, small speech-bubble shapes connected by lines across the table. Keep the main subject inside the central 60% of the frame. Landscape 3:2.
```

### 1.10 `cover-template.webp` แม่แบบและเอกสารอ้างอิง
```
Flat vector illustration with subtle depth, deep navy background (#101A20), primary blue (#1387C1) and light cyan-blue (#4DB3E6) highlights, small amber accents (#E0A84A), thin glowing lines, clean geometric shapes, calm professional mood of a government data agency, generous negative space, no text, no letters, no numbers, no logos, no watermark. Subject: three layered document sheets slightly fanned out, showing empty form fields as simple bars and boxes, with a ruler and a pen beside them. Keep the main subject inside the central 60% of the frame. Landscape 3:2.
```

### 1.11 `cover-project.webp` บัตรโครงการ
```
Flat vector illustration with subtle depth, deep navy background (#101A20), primary blue (#1387C1) and light cyan-blue (#4DB3E6) highlights, small amber accents (#E0A84A), thin glowing lines, clean geometric shapes, calm professional mood of a government data agency, generous negative space, no text, no letters, no numbers, no logos, no watermark. Subject: a board with three columns of small cards moving left to right, and a small amber flag marking a milestone at the end. Keep the main subject inside the central 60% of the frame. Landscape 3:2.
```

### 1.12 `cover-learning-path.webp` เส้นทางการเรียนรู้
```
Flat vector illustration with subtle depth, deep navy background (#101A20), primary blue (#1387C1) and light cyan-blue (#4DB3E6) highlights, small amber accents (#E0A84A), thin glowing lines, clean geometric shapes, calm professional mood of a government data agency, generous negative space, no text, no letters, no numbers, no logos, no watermark. Subject: a winding path with five glowing milestone dots climbing toward a small hill topped with an amber flag. Keep the main subject inside the central 60% of the frame. Landscape 3:2.
```

### 1.13 `cover-code-snippet.webp` Code Snippet
```
Flat vector illustration with subtle depth, deep navy background (#101A20), primary blue (#1387C1) and light cyan-blue (#4DB3E6) highlights, small amber accents (#E0A84A), thin glowing lines, clean geometric shapes, calm professional mood of a government data agency, generous negative space, no text, no letters, no numbers, no logos, no watermark. Subject: a code editor window with abstract colored horizontal lines instead of readable code, large curly-bracket shapes on both sides, and a puzzle piece snapping into the window. Keep the main subject inside the central 60% of the frame. Landscape 3:2.
```

---

## 2. หน้าแรก: ภาพแทนฉาก 3 มิติ

### 2.1 `illustrations/hero-knowledge-network.webp`
- **ใช้ที่:** แผงขวาของหน้าแรก แสดงเมื่อเครื่องไม่รองรับ WebGL หรือผู้ใช้ตั้งค่าลดการเคลื่อนไหว และแสดงระหว่างโหลด three.js
- **สั่ง GPT:** 1024×1024
- **ขนาดใช้งาน:** 1200×1100
```
Flat vector illustration with subtle depth, deep navy background (#101A20), primary blue (#1387C1) and light cyan-blue (#4DB3E6) highlights, small amber accents (#E0A84A), thin glowing lines, clean geometric shapes, calm professional mood of a government data agency, generous negative space, no text, no letters, no numbers, no logos, no watermark. Subject: a 3D network graph floating in dark space seen at a slight angle; one large glowing blue hub in the center, seven medium blue nodes arranged in a ring around it, each with three small grey satellite nodes, three amber nodes linking different parts of the ring with dashed lines. Soft depth of field so far nodes are dimmer. Square format.
```

---

## 3. บัญชีผู้ใช้

### 3.1 `illustrations/login-illustration.webp`
- **ใช้ที่:** หน้าเข้าสู่ระบบ ฝั่งซ้าย
- **สั่ง GPT:** 1024×1536
- **ขนาดใช้งาน:** 960×1200 (4:5)
```
Flat vector illustration with subtle depth, deep navy background (#101A20), primary blue (#1387C1) and light cyan-blue (#4DB3E6) highlights, small amber accents (#E0A84A), thin glowing lines, clean geometric shapes, calm professional mood of a government data agency, generous negative space, no text, no letters, no numbers, no logos, no watermark. Subject: a tall tower of knowledge rising upward, built from stacked books, document sheets, database cylinders and small network nodes, connected by glowing lines, with a few amber sparks near the top. Leave calm empty space at the bottom quarter. Portrait 2:3.
```

### 3.2 `illustrations/activate-2fa-phone.png`
- **ใช้ที่:** หน้า activate ขั้นสแกน QR (ประกอบคำอธิบาย ไม่ใช่ QR จริง)
- **สั่ง GPT:** 1024×1024 พื้นหลังโปร่งใส
- **ขนาดใช้งาน:** 480×480
```
Flat vector illustration, transparent background, primary blue (#1387C1) and light cyan-blue (#4DB3E6) with small amber accents (#E0A84A), clean geometric shapes, no text, no letters, no numbers, no logos, no watermark. Subject: a smartphone at a slight angle showing an abstract square pattern made of a few large blocks (clearly decorative, not a real scannable code), with a shield and check mark badge overlapping the lower right corner of the phone. Square format.
```

### 3.3 `avatars/avatar-default.png`
- **ใช้ที่:** รูปผู้เชี่ยวชาญหรือผู้ใช้ที่ยังไม่อัปโหลดรูป
- **สั่ง GPT:** 1024×1024 พื้นหลังโปร่งใส
- **ขนาดใช้งาน:** 256×256
```
Flat vector icon, transparent background outside a circle, the circle filled with dark blue (#14303D), a simple neutral person silhouette (head and shoulders, no facial features) in light cyan-blue (#4DB3E6), centered, minimal, no text, no letters, no logos. Square format.
```

---

## 4. ภาพแชร์ลิงก์

### 4.1 `brand/og-background.webp`
- **ใช้ที่:** ภาพตัวอย่างเมื่อแชร์ลิงก์ความรู้ใน Teams, LINE หรือเว็บอื่น
- **วิธีทำ:** ระบบวางชื่อเรื่อง ประเภท และโลโก้ทับฝั่งซ้ายด้วยโค้ด (สร้างภาพ OG อัตโนมัติต่อความรู้)
- **สั่ง GPT:** 1536×1024
- **ขนาดใช้งาน:** ครอปเป็น 1200×630
```
Flat vector illustration with subtle depth, deep navy background (#101A20), primary blue (#1387C1) and light cyan-blue (#4DB3E6) highlights, small amber accents (#E0A84A), thin glowing lines, clean geometric shapes, calm professional mood of a government data agency, no text, no letters, no numbers, no logos, no watermark. Wide banner: a glowing knowledge network graph occupying only the right third of the image, fading softly toward the center; the left two thirds is calm, nearly empty dark navy space reserved for text overlay. Keep everything important within the vertical middle 60% so it survives cropping to 1200x630. Landscape 3:2.
```

---

## 5. หน้าว่างและหน้าข้อผิดพลาด

ทุกภาพพื้นหลังโปร่งใส เพราะวางได้ทั้งธีมมืดและธีมสว่าง
- **โฟลเดอร์:** `public/images/empty/`
- **สั่ง GPT:** 1024×1024 พื้นหลังโปร่งใส

### 5.1 `empty-search.png` ค้นแล้วไม่พบผล (ใช้งาน 480×480)
```
Flat vector illustration, transparent background, primary blue (#1387C1) and light cyan-blue (#4DB3E6) with small amber accents (#E0A84A), clean geometric shapes, friendly and calm, no text, no letters, no numbers, no logos, no watermark. Subject: a large magnifying glass hovering over an empty document sheet, a faint dotted trail behind it, a small amber spark suggesting "try another search". Square format.
```

### 5.2 `empty-tasks.png` ไม่มีงานค้าง (ใช้งาน 480×480)
```
Flat vector illustration, transparent background, primary blue (#1387C1) and light cyan-blue (#4DB3E6) with small amber accents (#E0A84A), clean geometric shapes, friendly and calm, no text, no letters, no numbers, no logos, no watermark. Subject: a clipboard with a checklist where every item is checked, a small potted plant beside it, a relaxed and finished feeling. Square format.
```

### 5.3 `empty-notifications.png` ไม่มีแจ้งเตือน (ใช้งาน 480×480)
```
Flat vector illustration, transparent background, primary blue (#1387C1) and light cyan-blue (#4DB3E6) with small amber accents (#E0A84A), clean geometric shapes, friendly and calm, no text, no letters, no numbers, no logos, no watermark. Subject: a notification bell resting quietly on a small cushion, a crescent moon and two tiny stars above it. Square format.
```

### 5.4 `error-404.png` ไม่พบหน้า (ใช้งาน 560×560)
```
Flat vector illustration, transparent background, primary blue (#1387C1) and light cyan-blue (#4DB3E6) with small amber accents (#E0A84A), clean geometric shapes, friendly and calm, no text, no letters, no numbers, no logos, no watermark. Subject: two network nodes with a broken chain link floating between them, the broken ends glowing amber, small debris pieces drifting. Square format.
```

### 5.5 `error-500.png` ระบบขัดข้อง (ใช้งาน 560×560)
```
Flat vector illustration, transparent background, primary blue (#1387C1) and light cyan-blue (#4DB3E6) with small amber accents (#E0A84A), clean geometric shapes, friendly and calm, no text, no letters, no numbers, no logos, no watermark. Subject: a small server rack with one amber warning light, a wrench and a screwdriver leaning against it, suggesting maintenance in progress. Square format.
```

---

## 6. แนวคิดโลโก้ (ทางเลือก)

### 6.1 `brand/logo-concept.png`
- **ข้อควรรู้:** AI สร้างโลโก้เป็นภาพพิกเซล ใช้ได้แค่เป็นแนวคิด ต้องให้นักออกแบบวาดใหม่เป็น SVG ก่อนใช้จริง และตรวจว่าไม่ซ้ำกับเครื่องหมายของหน่วยงานอื่น
- **mockup ตอนนี้:** ใช้สัญลักษณ์จุดเชื่อมรูปตัว Y บนสี่เหลี่ยมมุมมนสีน้ำเงิน ถ้าชอบอยู่แล้วไม่ต้องสร้างใหม่
- **สั่ง GPT:** 1024×1024
```
Minimal flat app icon, rounded square filled with #1387C1, a white symbol of one central circle connected by three straight lines to three smaller circles forming a balanced Y-shaped network, generous padding, perfectly symmetrical, vector style, no text, no letters, no gradients, no shadows. Square format.
```

---

## ผลตรวจรอบแรก (2 ธ.ค. 2569)

ได้ครบ 24 ภาพ ชื่อไฟล์และขนาดถูกต้อง ไม่มีตัวอักษรหลุดในภาพ ภาพโปร่งใสใช้ได้ทั้งพื้นสว่างและพื้นมืด

**รอบสอง (2 ธ.ค. 2569):** สร้างใหม่ครบ 5 ภาพตาม prompt ฉบับแก้ด้านล่าง ตรวจแล้วไม่มีอาคาร ไม่มีตัวอักษร และรัน `scripts/build_images.py` แล้ว ภาพครบทั้ง 24 รายการ

**ต้องสร้างใหม่ 5 ภาพ (รอบแรก)** เพราะมีอาคารโดมแบบตะวันตก (คล้ายรัฐสภาสหรัฐฯ) ซึ่งไม่เหมาะกับหน่วยงานรัฐไทย:
`cover-aar.webp`, `cover-project.webp`, `cover-sop.webp`, `cover-template.webp`, `brand/og-background.webp`
ใช้ prompt เดิมของแต่ละภาพ แล้วต่อท้ายด้วยประโยคนี้:

```
No buildings, no architecture, no domes, no columns, no landmarks.
```

### prompt ฉบับแก้สำหรับ 5 ภาพ (คัดลอกไปใช้ได้ทันที)

**`covers/cover-aar.webp`** (สั่ง 1536×1024 → ใช้ 1200×900)
```
Flat vector illustration with subtle depth, plain deep navy background (#101A20) with no scenery, primary blue (#1387C1) and light cyan-blue (#4DB3E6) highlights, small amber accents (#E0A84A), thin glowing lines, clean geometric shapes, calm professional mood, generous negative space, no text, no letters, no numbers, no logos, no watermark. Subject: a circular arrow looping around a glowing amber lightbulb, with a magnifying glass examining a short horizontal timeline of dots, representing reflection and lessons learned. No buildings, no architecture, no domes, no columns, no landmarks, no skyline. Keep the main subject inside the central 60% of the frame. Landscape 3:2.
```

**`covers/cover-project.webp`** (สั่ง 1536×1024 → ใช้ 1200×900)
```
Flat vector illustration with subtle depth, plain deep navy background (#101A20) with no scenery, primary blue (#1387C1) and light cyan-blue (#4DB3E6) highlights, small amber accents (#E0A84A), thin glowing lines, clean geometric shapes, calm professional mood, generous negative space, no text, no letters, no numbers, no logos, no watermark. Subject: a board with three columns of small cards moving left to right, and a small amber flag marking a milestone at the end. No buildings, no architecture, no domes, no columns of a building, no landmarks, no skyline. Keep the main subject inside the central 60% of the frame. Landscape 3:2.
```

**`covers/cover-sop.webp`** (สั่ง 1536×1024 → ใช้ 1200×900)
```
Flat vector illustration with subtle depth, plain deep navy background (#101A20) with no scenery, primary blue (#1387C1) and light cyan-blue (#4DB3E6) highlights, small amber accents (#E0A84A), thin glowing lines, clean geometric shapes, calm professional mood, generous negative space, no text, no letters, no numbers, no logos, no watermark. Subject: four connected step cards flowing in a gentle zigzag from top-left to bottom-right, each card with a small check mark, a gear and a clipboard beside the last card. No buildings, no architecture, no domes, no columns, no landmarks, no skyline. Keep the main subject inside the central 60% of the frame. Landscape 3:2.
```

**`covers/cover-template.webp`** (สั่ง 1536×1024 → ใช้ 1200×900)
```
Flat vector illustration with subtle depth, plain deep navy background (#101A20) with no scenery, primary blue (#1387C1) and light cyan-blue (#4DB3E6) highlights, small amber accents (#E0A84A), thin glowing lines, clean geometric shapes, calm professional mood, generous negative space, no text, no letters, no numbers, no logos, no watermark. Subject: three layered document sheets slightly fanned out, showing empty form fields as simple bars and boxes, with a ruler and a pen beside them. No buildings, no architecture, no domes, no columns, no landmarks, no skyline. Keep the main subject inside the central 60% of the frame. Landscape 3:2.
```

**`brand/og-background.webp`** (สั่ง 1536×1024 → ใช้ 1200×630)
```
Flat vector illustration with subtle depth, plain deep navy background (#101A20) with no scenery, primary blue (#1387C1) and light cyan-blue (#4DB3E6) highlights, small amber accents (#E0A84A), thin glowing lines, clean geometric shapes, calm professional mood, no text, no letters, no numbers, no logos, no watermark. Wide banner: a glowing knowledge network graph occupying only the right third of the image; its central hub is a simple glowing circle with no icon inside, surrounded by small round nodes containing simple abstract icons (bar chart, database cylinder, folder, shield), fading softly toward the center; the left two thirds is calm, nearly empty dark navy space reserved for text overlay. No buildings, no architecture, no domes, no columns, no landmarks. Keep everything important within the vertical middle 60% so it survives cropping to 1200x630. Landscape 3:2.
```

**แก้แล้วด้วยสคริปต์:** `avatar-default.png` มีรอยเปื้อนสีขาว จึงวาดใหม่ให้คมด้วย `scripts/build_images.py` ไม่ต้องสั่ง GPT ใหม่

## เตรียมไฟล์ใช้งาน

วางภาพต้นฉบับไว้ใน `pic/` ตามชื่อในรายการนี้ แล้วรัน

```powershell
python scripts/build_images.py
```

สคริปต์สร้างไฟล์ใช้งานใน `public/images/` โดยไม่แก้ไฟล์ใน `pic/`:
- คัดลอกภาพ WebP ที่ขนาดถูกต้องแล้ว
- บีบอัด PNG โปร่งใสเหลือ 256 สี (ลดขนาดราว 80–90%)
- ทำภาพปกจัตุรัส 480×480 ใน `covers/square/` สำหรับการ์ดมือถือ โดยเติมขอบด้วยสีพื้นของภาพแทนการตัด
- วาด `avatar-default.png` ใหม่

## ตรวจภาพก่อนใช้

- [ ] ไม่มีตัวอักษรหรือตัวเลขแปลก ๆ หลุดมาในภาพ
- [ ] สีอยู่ในโทนธีม (ถ้าเพี้ยน สั่ง GPT ซ้ำพร้อมรหัสสี)
- [ ] วัตถุหลักอยู่กลางภาพ ครอปเป็น 4:3 และ 1:1 แล้วไม่ขาด (ภาพปก)
- [ ] ภาพโปร่งใสวางบนพื้นมืดและพื้นสว่างแล้วยังเห็นชัด
- [ ] ย่อขนาดแล้ว: ภาพปกไม่เกิน 200 KB, ภาพหน้าแรกไม่เกิน 300 KB
- [ ] ชื่อไฟล์ตรงกับรายการนี้ (ตัวพิมพ์เล็ก ใช้ขีดกลาง)

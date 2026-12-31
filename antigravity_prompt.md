# Antigravity Master Prompt: ToolNest (all-in-one file tools website)

Attach the reference frames, then paste everything below.

---

Build a responsive website called **ToolNest**: free image, PDF, Excel and print tools in one place.
Use the attached frames as the reference for colour, layout, spacing and motion only. Do not copy the HopeRise name, logo, text, photos or partner logos. Ignore the tan backdrop and 3D tilt around the screens; they are video presentation effects.

## Tech
Next.js (App Router), TypeScript, Tailwind CSS, Framer Motion. Process files in the browser wherever possible, with no login and no uploads to a server. Use Web Workers for heavy jobs.

## Design system
- White `#FCFCFC`, soft off-white `#F6F0E4`, cream `#F6E4CC`
- Text `#2A2A2A`, accent green `#39DA68`, pale green `#E6FAEC`
- Dark text on green buttons
- Headings: Bricolage Grotesque, extra bold, tight line height. Body: Inter
- Pill buttons, cards with 24px radius, thin light borders, almost no shadows
- Lots of white space, sections fading from white to cream, large curved section dividers

## Home page
1. Simple top nav: logo, Image, PDF, Excel, Print, All Tools
2. Huge centred hero: "All Your [rounded image pill] Files, One Place", green "Start Free" button, "Browse Tools" link
3. Three tool category cards; hovered card turns cream and shows a round green arrow
4. Count-up section in large green numbers (number of tools, formats supported, "0 files uploaded")
5. Upload card styled like the reference donation card: drag and drop, choose action, green button
6. Popular tools carousel with the centre card raised
7. "How it works" section
8. Closing call to action with floating circular images, then a cream footer

Motion: smooth scroll, fade-up on entry, count-up numbers, gentle hover. Respect reduced-motion settings.

## Tools
**Image**
- Convert between JPG, PNG, WEBP, BMP, GIF (first frame) and ICO; HEIC input via heic2any
- Compress, resize, crop, rotate, flip, batch with ZIP download (JSZip)
- Background remover (in-browser model such as @imgly/background-removal; check its licence), then transparent or solid colour background

**Print size maker**
- Passport and ID photos, 4x6, 5x7, A4, A3 and custom size in mm, cm or inch
- 300 DPI output, multiple copies on one sheet, margins and cut lines, export PDF or JPG

**PDF** (pdf-lib, pdf.js)
- Merge, split, reorder, delete, rotate and extract pages
- Image to PDF, PDF to image, compress
- Editor: add text, images, highlights, shapes, signature, watermark, page numbers; fill forms
- Password protect and unlock (with the user's password), using a library that supports encryption

**Excel and data**
- PDF tables to XLSX (SheetJS), with a preview the user can correct before download
- OCR for scanned pages and images (Tesseract.js)
- CSV, XLSX and JSON conversion

## Every tool page
Drop zone, options, preview, progress bar, download, "Clear files". Show clear errors for unsupported or large files. Works well on mobile.

## Build order
Do one phase at a time, test it, then wait for my approval.
1. Design system, home page, tool page template
2. Image tools
3. Print size maker
4. PDF tools
5. Excel and OCR
6. SEO pages per tool, speed and accessibility check

Never show a tool as working if it is not finished; label it "Coming soon".

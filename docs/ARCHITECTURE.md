# Zero-Touch Content Factory — System Architecture

**Zero-Touch Content Factory** là một hệ thống tự động hóa hoàn toàn việc sản xuất video ngắn, tin tức an ninh mạng (Threat Intelligence) từ một đoạn text đầu vào ngắn gọn. Hệ thống bao gồm Backend xử lý AI/Audio, Frontend Dashboard quản lý kịch bản, và Remotion Engine để render video.

## 1. Tổng quan các thành phần (Components)

Hệ thống được chia làm 3 layer chính:

### 1.1 Backend API (Node.js + Express)
Thư mục: `server/`
Chịu trách nhiệm quản lý database, giao tiếp với các API bên ngoài (LLM, TTS) và điều phối tiến trình render video.

*   **`server.js`**: Web server chính, cung cấp các REST API cho Dashboard (CRUD video, trigger generate script/audio, render video) và Server-Sent Events (SSE) để đẩy realtime status (progress bar) về client.
*   **`db.js`**: SQLite Database. Bảng `videos` lưu trữ toàn bộ trạng thái: `status`, `script` (đã parse từ LLM), file paths (`audio_paths`, `video_path`), `badge_text`, `badge_theme`, và `entities`.
*   **`llmService.js`**: Tích hợp Google Gemini AI. Nhận prompt đầu vào, trả về cấu trúc JSON hoàn chỉnh cho video bao gồm: kịch bản 4 scenes (Hook, Capability, Infrastructure, CTA), Badge cảnh báo (vd: `danger`, `warning`), các Entities (tên tổ chức, malware...), và dữ liệu trực quan (`metrics` hoặc `bullet_points`).
*   **`ttsService.js`**: Tích hợp Edge TTS (`msedge-tts`). Chuyển đổi text kịch bản của từng scene thành các file audio MP3 (giọng `en-US-AriaNeural`), tính toán độ dài frame của mỗi audio để đồng bộ với Remotion.

### 1.2 Frontend Dashboard (Vanilla JS/HTML/CSS)
Thư mục: `dashboard/`
Cung cấp giao diện quản trị mang phong cách UI Cyberpunk Dark Mode.

*   **`index.html`**: Chứa toàn bộ logic và UI của dashboard (Single Page Application).
    *   **List View**: Hiển thị danh sách các video đã tạo, trạng thái hiện tại (Draft, Generating, Rendering, Ready) và nút tải xuống.
    *   **Editor View**: Trình chỉnh sửa chi tiết video. Mọi trường dữ liệu do AI tạo ra đều có thể chỉnh sửa thủ công trước khi render:
        *   **Badge Editor**: Chỉnh sửa dòng chữ và mức độ cảnh báo (Theme: Danger, Warning, Info, Success).
        *   **Scene Editor**: Chỉnh sửa text đọc TTS, thêm xóa các điểm nhấn (Bullet points) hoặc metrics của biểu đồ.
    *   Real-time progress bars thông qua kết nối cơ chế SSE với Backend.

### 1.3 Remotion Render Engine (React + Remotion)
Thư mục: `src/`
Đảm nhiệm việc render nội dung ra file video MP4. Dựa trên dữ liệu kịch bản được truyền vào từ Backend.

*   **`Root.tsx`**: Entry point của Remotion, định nghĩa Composition `DynamicVideo` và kết nối với `ThreatTemplate`.
*   **`src/remotion/ThreatTemplate.tsx`**: Template chính của video. Thiết lập background lưới cyberpunk, hiệu ứng ambient pulse, nhạc nền (BGM), hiển thị `Badge` xuyên suốt video, và khởi tạo tuần tự các `Sequence` tương ứng với số lượng scene.
*   **`src/remotion/DynamicScene.tsx`**: Router của từng scene. Dựa vào trường `type` để render component visual tương ứng, đồng thời gắn file audio TTS tương ứng của scene đó kèm theo hiệu ứng âm thanh chuyển cảnh (Glitch SFX).
*   **Components (`src/components/`)**:
    *   `Badge.tsx`: Label cảnh báo tĩnh trên góc video với màu sắc dynamic và hiệu ứng phát sáng (Glow pulse).
    *   `CyberList.tsx`: Hiệu ứng hiển thị danh sách Bullet points lần lượt từ dưới lên với các marker cyberpunk.
    *   `CapabilityPhase.tsx`: Component linh hoạt, tự động hiển thị Biểu đồ cột (Bar Chart Race dùng `d3`) nếu có dữ liệu `metrics`, hoặc fallback sang `CyberList` nếu dữ liệu là `bullet_points`.
    *   `HookPhase.tsx`, `InfrastructurePhase.tsx`, `CTAPhase.tsx`: Các scene visual cơ bản khác cho phần Mở đầu, Bản đồ mạng lưới và Kêu gọi hành động.

---

## 2. Luồng hoạt động (Data Flow)

Toàn bộ quy trình diễn ra theo dạng Zero-Touch (người dùng chỉ cần nhập 1 lần, hệ thống tự lo phần còn lại), nhưng ở mỗi bước người dùng đều có thể can thiệp sửa đổi qua Dashboard.

1.  **Generate Script (LLM Stage):**
    *   Người dùng nhập Title và input text ngắn (VD: "Tin tặc tấn công Telegram...").
    *   Dashboard call `POST /api/videos/generate-script`.
    *   `llmService.js` xử lý và trả về JSON chứa cấu trúc kịch bản 4 scene. DB tạo record mới.
2.  **Edit & Review (Dashboard Stage):**
    *   Người dùng review script trên giao diện, chỉnh sửa Badge, sửa text của từng Scene, thay đổi Bullet points.
    *   Dashboard lưu lại vào DB thông qua `PUT /api/videos/:id`.
3.  **Generate Audio (TTS Stage):**
    *   Nhấn nút "Generate Voiceover". Dashboard call `POST /api/videos/:id/generate-audio`.
    *   `ttsService.js` loop qua các scenes, tạo file `.mp3` lưu vào `public/audio/`. Trả về event SSE update progress bar trên màn hình. Tính toán `durationInFrames` cho từng đoạn.
4.  **Render Video (Remotion Stage):**
    *   Nhấn nút "Render Video". Dashboard call `POST /api/videos/:id/render`.
    *   Server chạy terminal command `npx remotion render ...`. Các dữ liệu kịch bản, audio paths, badge được truyền thẳng vào React App thông qua `inputProps`.
    *   Remotion engine chạy, tạo ra file `.mp4` lưu trong `public/output/`. Trả về event SSE.
    *   Hoàn thành, Dashboard tải lại UI cho phép xem hoặc tải video.

---

## 3. Cấu trúc cơ sở dữ liệu (Schema)

| Cột | Chức năng |
| :--- | :--- |
| `id` | UUID của Video |
| `title`, `input_prompt` | Tiêu đề và nội dung gốc do user nhập |
| `status` | Trạng thái: `draft`, `generating_audio`, `audio_ready`, `rendering`, `ready`, `error` |
| `script` | (JSON) Kịch bản toàn bộ scenes, mỗi scene có `id`, `type`, `text`, `data`, `durationInFrames`... |
| `audio_paths` | (JSON) Hashmap lưu đường dẫn audio file của từng scene (`{ scene_id: "path/to.mp3" }`) |
| `badge_text`, `badge_theme`| Nội dung và màu cảnh báo (warning, danger, info) góc trái video |
| `entities` | (JSON) Mảng các key terms (tên tổ chức, malware, kĩ thuật mã hóa...) xuất hiện trong video |
| `video_path` | Đường dẫn trả ra của file MP4 cuối cùng |

---

## 4. Tùy biến và Mở rộng

*   **Thêm loại Scene mới**: Khai báo type mới cho prompt của GPT trong `llmService.js`, viết thêm 1 file Component UI trong `src/components/`, và map vào `DynamicScene.tsx` của Remotion.
*   **Thay đổi giọng TTS/Ngôn ngữ**: Đổi cấu hình `voice` trong `server/ttsService.js` (VD: sang tiếng Việt dùng giọng `vi-VN-HoaiMyNeural`).
*   **Giao diện (Visual)**: Tất cả hiệu ứng và màu sắc nằm trong thư mục `src/components/` (dùng CSS-in-JS hoặc inline styles của React, kết hợp với các API animation có sẵn của Remotion như `spring`, `interpolate`).

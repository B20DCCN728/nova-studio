# Nova Studio — Goal Plan

Studio sáng tác nhạc có AI cho rapper và ca sĩ: viết lời, flow, giai điệu, beat, giọng hát; tích hợp mọi LLM (local và API) và MCP; giao diện phát sáng phản ứng theo âm thanh.

> Repo riêng, khởi tạo từ phần nền của Arkham (đã chốt 2026-12-05).

## Đánh giá đầu vào (2026-12-05)

| Hạng mục | Kết quả |
|---|---|
| Sức khoẻ Arkham | Frontend: lint, typecheck, 66 test, build xanh. Backend: ruff, mypy, 46 test trên Postgres thật xanh. pip-audit, pnpm audit: không có lỗ hổng |
| Code review (mức high, backend) | 9 lỗi (4 quan trọng, 5 nhỏ), **đã sửa hết** ở commit `d257105`: toàn vẹn kiểu ở tầng DB, `required`, race khi đổi enum, JWT `realm_access`, chống ép tải JWKS |
| Bảo mật (tự rà; skill security-review cần remote nên chưa chạy) | Không có bí mật bị commit; Keycloak bật PKCE, chống brute-force, tắt direct grants; JWT kiểm tra đủ. Còn thiếu password policy và HTTPS (đã có trong kế hoạch Arkham 7.6) |
| Tái dùng được cho Nova | Design system (tokens, 3 theme, Panel vát góc), thư viện motion có reduced-motion, dockview, command palette, i18n vi/en, khung FastAPI + SQLAlchemy + Alembic, CI, quy trình nhánh/commit/test |

**Kết luận:**
1. Arkham đang ở trạng thái tốt và ổn định. Đó là nền móng đáng tái dùng, không cần đập đi.
2. Nova Studio **không nên** nhét vào Arkham. Hai sản phẩm khác mục tiêu (điều tra và sáng tác nhạc), khác người dùng, khác yêu cầu bảo mật. Gộp lại sẽ làm hỏng cả hai kế hoạch.
3. Hướng đi: **repo riêng**, khởi tạo bằng cách sao chép có chọn lọc phần nền từ Arkham (giai đoạn 0), rồi đi theo thứ tự giá trị: LLM → lời nhạc → nhạc ký hiệu → âm thanh → UI trình diễn → MCP.
4. Arkham tạm dừng sau 1.2 (đã merge, CI xanh). Tiếp tục 1.3 khi bạn muốn.

## Quyết định & giả định

| Câu hỏi | Mặc định đang dùng |
|---|---|
| Repo | ✔ Đã chốt: repo riêng `nova-studio`, GitHub private |
| Mục đích | Dùng cá nhân trước, nhưng **giữ khả năng thương mại**: không dùng thư viện AGPL/phi thương mại trong lõi |
| Phần cứng | ✔ Đã kiểm tra: NVIDIA GTX 1650 **4GB VRAM** (đúng ngưỡng tối thiểu ACE-Step) → **API trước** (Lyria qua Gemini API); ACE-Step là tuỳ chọn thử nghiệm, LLM local dùng model nhỏ (≤ 4B, lượng tử hoá) |
| Người dùng | Một người dùng, chạy local; không cần Keycloak ở giai đoạn đầu (thêm OIDC khi có cộng tác) |
| Ngôn ngữ | Tiếng Việt mặc định, có tiếng Anh; lời nhạc hỗ trợ vi, en, ko |

## Ngoài phạm vi (không làm)

- Nhái giọng hoặc dùng tên nghệ sĩ thật để sinh nhạc ("hát như Jungkook"). Chỉ hỗ trợ **dòng nhạc/phong cách**.
- Nhân bản giọng người khác khi không có đồng ý bằng văn bản.
- Tải hoặc huấn luyện trên nhạc có bản quyền không có giấy phép.
- Tự động đăng phát hành lên nền tảng thay người dùng.

## Kiến trúc: module, ports & adapters, chuẩn OOP

```
core/            Module (ABC, vòng đời register/start/stop), Container (DI), EventBus, Registry
ports/           LLMProvider, MusicGenerator, VoiceAnalyzer, StemSeparator, Store  (interface)
adapters/        openai_compat, claude, gemini, lyria, ace_step, demucs, ...       (cài đặt cụ thể)
modules/         llm, lyrics, genre, theory (MIDI/ABC), audio, vocal, mcp, project, collab
genres/          mỗi dòng nhạc = một GenreProfile (dữ liệu + strategy), thêm file là thêm dòng
```

- Thêm model hoặc nhà cung cấp mới = thêm adapter + một dòng YAML, không sửa lõi.
- Module chỉ phụ thuộc **port**, không phụ thuộc adapter. Test dùng adapter giả.
- Frontend chia theo feature module tương ứng; giao tiếp backend qua REST + WebSocket (stream token, tiến độ sinh nhạc).

## Stack

- Frontend: React 18, TypeScript, Vite, TanStack Query, Tailwind v4, shadcn/ui; Motion, GSAP; react-three-fiber + postprocessing (bloom); wavesurfer.js v7; Tone.js + smplr; @tonejs/midi; abcjs; pitchy; Meyda
- Hiệu ứng: Magic UI, Aceternity UI, React Bits (kiểm tra license từng component trước khi đưa vào)
- Backend: FastAPI, SQLAlchemy 2, Alembic, Pydantic v2, pytest; worker GPU riêng (Python) cho model âm thanh
- LLM: adapter OpenAI-compatible (Ollama, vLLM, LM Studio, llama.cpp, DeepSeek, Qwen, Gemini compat, Mistral, OpenRouter) + native Claude + native Gemini
- Âm thanh: Lyria 3.5 (Gemini API), ACE-Step 1.5 (local), Demucs (tách stem)
- MCP: spec 2026-07-28, transport Streamable HTTP (không dùng SSE đã deprecate)
- Dữ liệu: SQLite cho bản local một người dùng → Postgres khi có cộng tác; file âm thanh trên đĩa → MinIO khi cần

## Mục tiêu lớn

- **N1 Nền móng**: chạy bằng một lệnh, lõi module/DI có test, CI xanh.
- **N2 LLM**: dùng được mọi model local và API qua một giao diện, có router và fallback.
- **N3 Lời nhạc**: trợ lý rap/hát mạnh nhất cho tiếng Việt.
- **N4 Âm nhạc**: từ ý tưởng → MIDI nghe ngay → bài có giọng hát.
- **N5 Trình diễn**: UI phát sáng phản ứng âm thanh, mượt 60fps.
- **N6 Mở rộng**: MCP server/client, cộng tác, xuất bản.

---

## Giai đoạn 0 — Nền móng (tuần 1)

| # | Việc | Hoàn thành khi |
|---|---|---|
| 0.1 ✅ | Repo `nova-studio`, monorepo `backend/ frontend/ worker/ docs/`, README | Cây thư mục và lệnh chạy |
| 0.2 ✅ | Port design system từ Arkham + token glow (màu phát sáng, cường độ bloom, nhịp pulse) | Đổi theme đổi toàn bộ; contrast WCAG AA |
| 0.3 ✅ | Lõi `core/`: `Module` ABC, `Container`, `EventBus`, `Registry`; nạp module từ cấu hình | Test: module đăng ký, khởi động, dừng đúng thứ tự; thiếu phụ thuộc báo lỗi rõ |
| 0.4 ✅ | CI: ruff, mypy, pytest, eslint, tsc, vitest | Pipeline xanh |
| 0.5 ✅ | Quản lý bí mật: API key lưu trong OS keychain (fallback `.env`), không bao giờ gửi về frontend | Test: API key không xuất hiện trong response/log |

## Giai đoạn 1 — Lớp LLM đa nhà cung cấp (tuần 2)

| # | Việc | Hoàn thành khi |
|---|---|---|
| 1.1 ✅ | Port `LLMProvider` (stream, tool call, JSON schema output) + adapter OpenAI-compatible | Chạy được với Ollama local và ít nhất 2 API (DeepSeek, Qwen) — *đã chạy thật với Ollama + qwen3:1.7b trên GTX 1650 (complete ~1 s, stream, JSON schema); DeepSeek/Qwen: test giả lập, chạy thật khi có khoá* |
| 1.2 ✅ | Adapter native Claude (Opus/Sonnet/Haiku 5.5) và Gemini | Stream + tool use + structured output qua cùng port — *Claude qua SDK `anthropic`; Gemini qua endpoint OpenAI-compatible chính thức (SDK `google-genai` để dành cho Lyria ở 4.1)* |
| 1.3 ✅ | Model registry YAML: tên, nhà cung cấp, năng lực, giá | Thêm model mới không sửa code |
| 1.4 ✅ | Router theo tác vụ (gợi ý vần → model nhanh; viết cả bài → model mạnh) + fallback local khi mất mạng | Test router chọn đúng; rút mạng vẫn chạy bằng Ollama |
| 1.5 ✅ | UI chọn model, stream token, đồng hồ token/chi phí | Đổi model giữa chừng không mất ngữ cảnh |

## Gộp Music AI Studio (2026-12-05) ✅

Theo yêu cầu, dự án Music AI Studio (đã có sẵn) được gộp vào Nova thành một ứng dụng:

| # | Việc | Kết quả |
|---|---|---|
| M.1 ✅ | Backend: `engine/` (phân tích audio librosa, hợp âm/MIDI, motif, pitch giọng, lời tiếng Việt, Opus/AAC/HLS, ảnh) + `StudioModule` (dự án, track, ảnh, audio, music, vocal, lyrics, agents); mọi API dưới `/api/v1` | 120 test backend xanh; sửa lỗi HLS trên Windows |
| M.2 ✅ | Agent của Music AI Studio chạy qua router LLM đa nhà cung cấp (thay client chỉ-OpenAI) | Agent producer trả lời thật qua Ollama local |
| M.3 ✅ | Frontend: dashboard Music AI Studio làm giao diện chính (Library, Projects, Analyze, Harmony & MIDI, Vocal, Lyrics, Agents, player, 4 theme) + trang Nova: **Beat Studio** (máy beat, visualizer, lời theo ô nhịp, trợ lý AI lưu vào dự án) và **Models & khoá API** | 16 test frontend, chụp màn hình kiểm tra |

Đã có sẵn nhờ gộp (một phần các việc sau): 2.1 đếm âm tiết/vần tiếng Việt, 3.1/3.4 hợp âm → MIDI, 4.4 pitch giọng (offline), 5.1 waveform + HLS.

## Giai đoạn 2 — Lời nhạc (tuần 3–4)

| # | Việc | Hoàn thành khi |
|---|---|---|
| 2.1 | Bộ phân tích âm tiết + vần tiếng Việt (vần, thanh) và tiếng Anh (phoneme) | Dò vần đa âm tiết đúng trên bộ test |
| 2.2 | `GenreProfile` + 6 dòng đầu: hip-hop/trap, pop, K-pop, phonk, drill, V-pop | Mỗi profile có BPM, cấu trúc, mẫu flow; thêm dòng = thêm file |
| 2.3 | Lưới flow: âm tiết rơi vào phách theo BPM, nhấp nháy theo nhạc | Kéo âm tiết sang phách khác được |
| 2.4 | **Kiểm tra thanh điệu – giai điệu tiếng Việt**: cảnh báo khi đường giai điệu ngược thanh | Bắt đúng các ca mẫu (thanh sắc trên nốt đi xuống…) |
| 2.5 | Trợ lý lời (LLM): gợi ý câu tiếp, punchline, viết lại theo dòng nhạc; vần cùng nhóm sáng cùng màu | Gợi ý giữ đúng số âm tiết và vần đã chọn |
| 2.6 | Chế độ luyện freestyle: beat + từ khoá ngẫu nhiên + đếm giờ | Chạy được không cần mạng |

## Giai đoạn 3 — Âm nhạc ký hiệu (tuần 5)

| # | Việc | Hoàn thành khi |
|---|---|---|
| 3.1 | LLM sinh hợp âm/giai điệu/beat dạng JSON có schema → MIDI | Mọi model ở giai đoạn 1 đều sinh MIDI hợp lệ (có validate + tự sửa) |
| 3.2 | Phát trong trình duyệt bằng Tone.js + smplr (piano, trống, bass, synth) | Nghe được trong < 1s sau khi sinh |
| 3.3 | Piano roll + timeline sửa nốt, đổi tempo/key | Sửa xong nghe ngay |
| 3.4 | Hiển thị bản nhạc (abcjs) và xuất MIDI | Mở được file MIDI trong DAW |

## Giai đoạn 4 — Âm thanh (tuần 6–7)

| # | Việc | Hoàn thành khi |
|---|---|---|
| 4.1 | Port `MusicGenerator` + adapter Lyria (Gemini API): lời có tag section + mô tả phong cách → bài có giọng | Sinh bài từ lời ở giai đoạn 2 |
| 4.2 | Adapter ACE-Step 1.5 chạy trong worker GPU (tuỳ chọn) | Cùng giao diện với Lyria; bật/tắt theo cấu hình |
| 4.3 | Tách stem (Demucs) | Tách vocal/trống/bass/khác từ file người dùng tải lên |
| 4.4 | Phòng thu giọng: ghi âm, phát hiện cao độ realtime (pitchy), đo quãng giọng, gợi ý key | Độ trễ hiển thị cao độ < 50ms |
| 4.5 | Hàng đợi job sinh nhạc, báo tiến độ qua WebSocket, huỷ được | Sinh nhiều bài không treo UI |

## Giai đoạn 5 — UI trình diễn (tuần 8)

| # | Việc | Hoàn thành khi |
|---|---|---|
| 5.0 ✅ | Khung Studio làm sớm theo yêu cầu: 3 cột (dòng nhạc · transport + visualizer 2D Canvas + beat 16 bước Web Audio · lời đếm âm tiết + trợ lý AI có ngữ cảnh bài) | Phát beat thật, visualizer phản ứng âm thanh, test |
| 5.1 | Waveform phát sáng (wavesurfer.js + regions, playhead glow) | Zoom, chọn vùng, lặp vùng |
| 5.2 | Visualizer 3D: R3F + bloom + `AnalyserNode` (hạt nổ theo kick, vòng sáng theo bass) | ≥ 60fps trên máy tầm trung |
| 5.3 | Chủ đề theo dòng nhạc (phonk tím đỏ + nhiễu VHS, K-pop pastel neon, drill tối lạnh, lo-fi hạt film) | Đổi dòng nhạc đổi chủ đề mượt |
| 5.4 | Hiệu ứng component: border beam, spotlight, aurora, chữ động | Tất cả tắt khi `prefers-reduced-motion` (có test) |
| 5.5 | Storybook + kiểm tra hiệu năng (ngân sách fps, kích thước bundle) | Lighthouse a11y ≥ 90 |

## Giai đoạn 6 — MCP (tuần 9)

| # | Việc | Hoàn thành khi |
|---|---|---|
| 6.1 | MCP server: tool `analyze_lyrics`, `suggest_rhymes`, `generate_midi`, `generate_song`, `separate_stems`, `check_vietnamese_tones` | Claude Code / Claude Desktop gọi được |
| 6.2 | MCP client: kết nối server ngoài, liệt kê tool, cho LLM trong app dùng | Thêm server qua UI; mỗi lần gọi tool có xác nhận |
| 6.3 | Bảo mật MCP: OAuth có kiểm tra `iss`, giới hạn quyền theo tool | Test chặn tool chưa được cấp quyền |

## Giai đoạn 7 — Dự án, cộng tác, xuất bản (tuần 10)

| # | Việc | Hoàn thành khi |
|---|---|---|
| 7.1 | Dự án: lưu lời, MIDI, audio, phiên bản | Mở lại đúng trạng thái |
| 7.2 | Xuất WAV/MP3, stem, MIDI, lời có mốc thời gian (LRC) | Mở được trong DAW / trình phát |
| 7.3 | Tìm đoạn hook 15–30s cho video ngắn | Gợi ý đoạn có năng lượng cao nhất |
| 7.4 | Cộng tác realtime (Yjs) + OIDC khi có nhiều người | Hai người cùng sửa lời thấy nhau < 300ms |

## Giai đoạn 8 — Hoàn thiện (tuần 11–12)

| # | Việc | Hoàn thành khi |
|---|---|---|
| 8.1 | E2E Playwright: ý tưởng → lời → MIDI → bài → xuất | Chạy trong CI |
| 8.2 | Tài liệu người dùng + kiến trúc + hướng dẫn viết module/adapter mới | `docs/` đầy đủ |
| 8.3 | Demo 5 phút: một bài V-pop và một bài rap từ đầu đến cuối | Chạy trơn |

---

## Phụ lục: dòng nhạc → GenreProfile

| Dòng nhạc | Đặc trưng chính (để mã hoá trong profile) | Nghệ sĩ tham chiếu (chỉ để nghiên cứu, không dùng để sinh nhạc) |
|---|---|---|
| Hip-hop / trap | 130–150 BPM (half-time), hi-hat cuộn, 808 | Tyga, Lil Pump |
| Pop | 100–125 BPM, hook ngắn lặp lại, verse–pre–chorus | Justin Bieber, Selena Gomez |
| Rap-pop / melodic rap | Giai điệu hát-rap lẫn lộn, guitar/synth mềm | Post Malone |
| K-pop | Chuyển đoạn đột ngột, dance-pop, bridge rap | BTS, Jungkook |
| Phonk | Cowbell, sample Memphis, 808 méo | — |
| Rage rap | Synth chói, năng lượng cao | — |
| Drill (UK/NY) | Trống trượt, 140 BPM, bass glide | — |
| Latin / reggaeton | Nhịp dembow | Bad Bunny |
| Afrobeats / Amapiano | Log drum, nhịp swing | — |
| V-pop | Giai điệu theo thanh điệu tiếng Việt | — |
| Lo-fi / hyperpop / EDM / jersey club | Bổ sung sau 6 dòng đầu | — |

## Cách làm việc

- Mỗi việc trong bảng là một nhánh và một commit nhỏ, có test; đánh dấu ✅ khi xong.
- Không hard-code bí mật; API key trong keychain hoặc `.env` (không commit).
- Trước khi thêm thư viện: kiểm tra license (tránh AGPL/phi thương mại trong lõi).

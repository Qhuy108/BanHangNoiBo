# Quản Lý Bán Hàng Nội Bộ (`sales-app`)

## 1. Mục tiêu dự án
Website **Mobile-first** phục vụ nhóm 4 thành viên bán **1 sản phẩm duy nhất** qua các kênh social (`Facebook`, `TikTok`, `Zalo`) và chào hàng trực tiếp (`Chào trực tiếp`), giúp:
- Nhập đơn siêu tốc trên điện thoại (chế độ `Giao hẹn` và `Bán trực tiếp`).
- Theo dõi lịch giao hàng, trạng thái thanh toán (`Đã chuyển khoản` / `COD`), và nhắc việc tự động.
- Đánh giá hiệu suất 4 thành viên, thống kê theo kênh bán và xuất báo cáo CSV cho đồ án.
- Tích hợp Telegram Bot nhắc lịch giao hàng và Trợ lý AI hỗ trợ tra cứu / đề xuất thao tác có xác nhận.

## 2. Kiến trúc & Công nghệ sử dụng
- **Framework:** Next.js `16.5.0` (App Router, TypeScript, `output: 'standalone'`), React `19`, Tailwind CSS `4`, `lucide-react`.
- **Database & ORM:** PostgreSQL `16` + Prisma `6.19.3` (tách DB khỏi container ứng dụng).
- **Xác thực:** Cookie JWT HS256 (`jose` ở tầng Edge `src/proxy.ts`) + băm mật khẩu `crypto.scryptSync` (Node.js built-in).
- **Kiểm thử:** Vitest (`vitest run`).
- **Hạ tầng triển khai:** Docker + GitHub Actions (`ghcr.io`) → Azure Container Apps & Azure Database for PostgreSQL Flexible Server.

## 3. Nhật ký triển khai
- **Giai đoạn 1 — Task 1:**
  - Khởi tạo dự án `sales-app` với phiên bản cố định (`next@16.5.0`, `prisma@6.19.3`, `@prisma/client@6.19.3`).
  - Thiết lập `docker-compose.yml` chạy PostgreSQL 16 local, chạy migration `20261206083304_init` và seed 4 tài khoản tạm (`leader@nhom.local`, `tv2@nhom.local`, `tv3@nhom.local`, `tv4@nhom.local`).
  - Lưu đặc tả kỹ thuật tại `docs/TECHNICAL_SPEC.md`.
- **Giai đoạn 1 — Task 2:**
  - Cài đặt `src/lib/pricing.ts` (giá bậc thang 15.000đ cho 1 món, 10.000đ/món từ 2 món) và `src/lib/time.ts` (xử lý & hiển thị múi giờ Việt Nam `Asia/Ho_Chi_Minh`).
  - Xác minh 11/11 unit tests (`tests/pricing-and-time.test.ts`) và `tsc --noEmit` đều pass.
- **Giai đoạn 2 — Task 3–5 & Rà soát bảo mật (`quality-critic`):**
  - Cài đặt xác thực tách Edge/Node (`src/lib/session.ts` + `src/lib/password.ts` + `src/lib/auth-server.ts`), `src/proxy.ts` chuẩn Next.js 16, RBAC (`src/lib/permissions.ts`), và API quản lý 4 thành viên (`PATCH /api/users/[id]`, `/api/auth/*`, `/api/health`).
  - Cài đặt CRUD đơn hàng (`src/lib/orders.ts`, `/api/orders/*`) hỗ trợ 2 chế độ `SCHEDULED` / `DIRECT`, bộ lọc đa chiều, reset cờ nhắc Telegram khi đổi giờ hẹn.
  - Cài đặt Dashboard thống kê theo ngày giao thành công (`src/lib/analytics.ts`, `/api/dashboard`) và xuất Excel CSV UTF-8 BOM chống formula injection (`src/lib/csv.ts`, `/api/export/orders`).
  - Khắc phục các phát hiện của `quality-critic` (chặn ép kiểu `totalAmount=0`, chặn tràn `INT4`, bắt `P2025`, chặn whitespace CSV injection, email/password validation); xác minh **29/29 tests** và `tsc --noEmit` pass 100%.
- **Giai đoạn 3 — Task 6 & Rà soát Frontend (`quality-critic`):**
  - Xây dựng giao diện Mobile-first 4 tab đáy (`/` Hôm nay, `/orders` Đơn hàng & Bộ lọc, `/dashboard` Hiệu suất & Xuất CSV, `/chat` Placeholder) + `/login` + Bottom Sheet (`OrderFormSheet`, `OrderDetailSheet`, `ProfileTeamSheet`) dùng native `<dialog>`.
  - Khắc phục các phát hiện của `quality-critic` (reset stale state & `new-password` autofill ở `ProfileTeamSheet`, tăng khoảng trống cuộn tránh nút `+ Tạo đơn` che nút `Đã giao`, safe-area padding ở `BottomSheet`, `AbortController` chống race condition fetch, giữ state chuỗi cho ô số lượng/tổng tiền khi nhập trên mobile).
  - Nâng cấp giao diện theo ảnh mẫu (iOS Soft Periwinkle & Crisp White) + tích hợp 6 mẫu motion từ `lucian-uxui` (`#039`, `#041`, `#047`, `#435`, `#305`, `#003`); khắc phục toàn bộ phát hiện Critical/High/Medium của `quality-critic` (focus trap & `inert` cho `FilterDrawer`, kẹp `dt` & dừng hold khi ẩn tab cho `HoldToDeleteButton`, vùng chạm >= 44px, `custom` state trên `PeriodSegmentedControl`, chống tràn ngang 375px).
  - Xác minh **29/29 tests**, `tsc --noEmit` và `npm run build` pass 100%.
- **Giai đoạn 4 — Task 7 (Docker Production, GHCR CI & Azure Guide):**
  - Tạo multi-stage `Dockerfile` (Node 24 Alpine, cài `openssl`, Prisma `6.19.3` migrate offline, non-root `nextjs`), `docker-entrypoint.sh` (LF), `prisma/bootstrap-seed.mjs` (chỉ seed khi DB trống), cập nhật `COOKIE_SECURE` trong `src/lib/auth-server.ts` và `docker-compose.yml` full-stack.
  - Kiểm thử chạy thật `docker compose up --build -d`: migration, bootstrap check, `GET /api/health` (`200`), `POST /api/auth/login` (`200`), `GET /api/auth/me` (`200`) đều pass.
  - Tạo `.github/workflows/ci-docker.yml` (test + build + đẩy GHCR) và tài liệu `docs/AZURE_DEPLOY.md` cho gói Azure for Students.
  - Khắc phục các phát hiện của `quality-critic` (thêm `docker/setup-buildx-action@v3` & `permissions` tối thiểu cho CI, bỏ mật khẩu seed fallback ở production, `chmod 0755` entrypoint, bind Postgres Docker về `127.0.0.1`, hướng dẫn dùng Azure Container Apps Secrets).
  - Đẩy nhánh `main` lên GitHub (`Qhuy108/BanHangNoiBo`), tạo Azure Container Apps (`cae-sales-internal` & `sales-internal-app`, region `East Asia`, `minReplicas=1`, `0.25 vCPU · 0.5Gi`), test 4G ổn định và tắt `AUTO_SEED_IF_EMPTY=false` (chốt GATE 4).
- **Giai đoạn 5 — Task 8 (Telegram Bot Nhắc Giao Hàng Tự Động):**
  - Cài đặt `src/lib/telegram.ts` (escape HTML an toàn, fallback `@telegramUsername` → `<b>Tên</b>`, gọi Bot API có timeout), `src/lib/reminders.ts` (nhắc trước 30 phút, cảnh báo quá hạn, tóm tắt sáng 08:00–08:30 `UTC+7`, khóa nguyên tử + rollback cờ/log khi lỗi mạng), `src/instrumentation.ts` (khởi chạy scheduler đơn lẻ khi `ENABLE_IN_PROCESS_CRON=true`), và `POST /api/cron/reminders` (xác thực `x-cron-secret` constant-time).
  - Xác minh **39/39 tests** (`tests/reminders.test.ts` + toàn bộ suite), `npx tsc --noEmit` và `npm run build` pass 100%. *(Tạm giữ tắt `ENABLE_IN_PROCESS_CRON="false"` theo yêu cầu Huy; sẵn sàng bật lại sau).*
- **Giai đoạn 6 — Task 9 (Trợ lý AI `deploy.com` & Rà soát bảo mật `quality-critic`):**
  - Smoke-test thực tế `https://api.deploy.com/api/v1` (`deepseek-ai/deepseek-v4.1-flash-1017`): xác nhận hỗ trợ OpenAI `tools` chuẩn và lưu ý cần `max_tokens >= 2048` + giữ `reasoning_content` giữa các vòng gọi tool.
  - Cài đặt `src/lib/ai.ts` (5 tools: `get_today_summary`, `search_orders`, `get_team_kpi`, `propose_create_order`, `propose_mark_delivered`; che SĐT `***123`, ép RBAC theo vai trò, không tự ghi DB), `POST /api/chat` (`src/app/api/chat/route.ts`), `src/components/AiActionCard.tsx` (`Xác nhận lưu` / `Bỏ qua`), `src/components/ChatWorkspace.tsx`, và trang `/chat` (`src/app/(app)/chat/page.tsx`).
  - Khắc phục các phát hiện High/Medium/Low của `quality-critic` (khóa `useRef` chống double-submit, đếm đủ > 10 đơn ở `get_today_summary`, báo lỗi tên thành viên không khớp cho `LEADER`, hiển thị `Ghi chú` trên thẻ xác nhận, giữ lại input khi lỗi mạng, ưu tiên đơn của `MEMBER` khi chốt theo tên, vòng tổng hợp cuối khi hết lượt tool, tối ưu text gọn cho mobile 375px); xác minh **51/51 tests** (6 file), `npx tsc --noEmit` và `npm run build` pass 100%.
- **Tối ưu hiệu năng & INP (Modern Web Guidance):**
  - Bỏ client waterfall bằng SSR preload `initialOrders` / `initialData` cho `/`, `/orders`, `/dashboard`, thêm `loading.tsx`, và gộp 2 query DB tại `src/app/(app)/layout.tsx` còn 1 query duy nhất.
  - Tối ưu INP: lọc `Cả nhóm` ↔ `Của tôi` 0ms ở client, Optimistic UI (kèm rollback) cho nút `Đã giao`, SWR cache theo kỳ ở Dashboard, hỗ trợ `countOnly=1` ở `/api/orders`, và lazy-load các BottomSheet/FilterDrawer bằng `next/dynamic`.
  - Nâng cấp animation thanh điều hướng & tab gạt sang GPU `transform: translate3d(...)`, áp dụng `content-visibility: auto` (cho phần tử dưới nếp gấp) + `contain: layout style paint` (kèm `@supports` fallback) cho modal/danh sách dài. Xác minh **52/52 tests** (6 file), `npx tsc --noEmit` và `npm run build` pass 100%.
  - Sửa lỗi cập nhật chậm & cache cũ khi chuyển tab: bỏ `prefetch={true}` trên thanh điều hướng (tránh Client Router Cache 5 phút cho dynamic routes), cập nhật danh sách 0ms trực tiếp từ response `POST`/`PATCH`/`DELETE` ở `TodayClient`/`OrdersClient`, làm sạch cache Dashboard khi có `initialData` mới và gọi `router.refresh()` đồng bộ nền.
  - Gia cố đồng bộ mutation & chống race condition (`/goal` + `quality-critic`): gọi `revalidatePath` + header `Cache-Control: no-store`, dùng `suppressedIdsRef` + `recentCreatedRef` + `keepalive: true` ở `TodayClient`/`OrdersClient`/`OrderFormSheet`/`OrderDetailSheet`/`AiActionCard`, đồng bộ mutation đang chạy giữa 4 tab qua `AppShell`, sửa lỗi kẹt spinner & khóa phiên modal mở nhanh, và xác minh **53/53 tests** (6 file), `npx tsc --noEmit`, `npm run build` pass 100%.

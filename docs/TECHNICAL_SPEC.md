# Đặc Tả Kỹ Thuật (v2) — Web Quản Lý Bán Hàng Nội Bộ (Nhóm 4 Thành Viên)

> **Tài liệu nguồn chân lý (Single Source of Truth)** đã được đối soát kỹ thuật và vá toàn bộ 16 rủi ro/lỗi ẩn, tối ưu cho hạn chót **5 ngày** ra bản chạy thật trên Azure.

## 1. Mục Tiêu, Phạm Vi & Mốc Thời Gian

### 1.1 Mục tiêu cốt lõi
Ứng dụng web **Mobile-first** cho nhóm 4 thành viên bán **1 sản phẩm duy nhất** qua các kênh social (`Facebook`, `TikTok`, `Zalo`) và chào hàng trực tiếp (`Chào trực tiếp`):
1. Nhập đơn siêu tốc trên điện thoại (3–5 giây), không gây tắc quy trình ngoài đường.
2. Xem hàng đợi giao hàng (giờ hẹn, địa điểm mở Google Maps, nút gọi SĐT, nút bấm lớn Đã giao).
3. Phân biệt rõ thanh toán (`Đã chuyển khoản` / `COD`) và trạng thái (`Chưa giao` / `Đã giao` / `Đã hủy`).
4. Dashboard xếp hạng 4 thành viên, thống kê kênh bán (tính theo **ngày giao thành công**) và xuất Excel/CSV chuẩn tiếng Việt.
5. **Giai đoạn sau khi đã lên sóng Azure:** Bổ sung **Telegram Bot** nhắc giao hàng (trước 30p, quá hạn, tóm tắt 8h sáng) và **Trợ lý AI** (`deploy.com`) có che SĐT khách hàng và thẻ xác nhận trước khi ghi DB.

### 1.2 Ngoài phạm vi (Non-Goals — YAGNI)
- Không quản lý nhiều SKU, biến thể, tồn kho hay giá vốn/lợi nhuận.
- Không lưu ảnh chụp bill CK và không lưu link FB/Zalo khách.
- Không tách người chốt đơn và người đi giao (1 người phụ trách trọn đơn).
- Không làm nút xác nhận nộp tiền mặt COD vào quỹ nhóm (nhóm tự gạch sổ ngoài).
- Không xây dựng phòng chat 4 thành viên trên web.

---

## 2. Kiến Trúc Tổng Thể & Hạ Tầng Azure for Students + Docker

```mermaid
flowchart LR
    U["4 Thành viên (Điện thoại 4G)"] -->|HTTPS| APP["Azure Container Apps (minReplicas=1)\n1 Docker Image: Next.js 16.5 Standalone"]
    APP -->|Prisma 6.19.3 / SSL| DB[("Azure Database for PostgreSQL\nFlexible Server")]
    APP -->|"GĐ 5: Scheduler (1p/lần, UTC+7)"| TG["Telegram Bot API\n(Nhóm 4 thành viên)"]
    APP -->|"GĐ 6: OpenAI-Compatible API\n(SĐT đã che ***123)"| AI["deploy.com\n(deepseek-ai/deepseek-v4.1-flash-1017)"]
    GH["GitHub Repo: BanHangNoiBo\n(GitHub Actions CI)"] -->|"Build & Push Image"| GHCR["GitHub Container Registry (ghcr.io)"]
    GHCR -->|"Huy cập nhật 1-click trên Azure Portal"| APP
```

### 2.1 Phiên bản cố định & Bộ công nghệ (Pinned Versions)
- **Thư mục mã nguồn:** `d:\Quản lý bán hàng nội bộ\sales-app\` (tên không dấu để tránh lỗi CLI/Docker; git repo khởi tạo trong `sales-app` đẩy lên GitHub repo **`BanHangNoiBo`**).
- **Web App & API:** **Next.js `16.5.0`** (App Router, TypeScript, `output: 'standalone'`, dùng **`src/proxy.ts`** thay `middleware.ts`), React `19`, Tailwind CSS, `lucide-react`.
- **Database & ORM:** PostgreSQL `16` (Local: `docker-compose.yml`; Production: **Azure Database for PostgreSQL Flexible Server** với `sslmode=require`) + **Prisma `6.19.3`** (`prisma` + `@prisma/client` cố định bản `6.19.3`, không lên bản 7/8).
- **Xác thực tách rõ Edge vs Node:**
  - `src/lib/session.ts` (Edge-safe, chỉ dùng `jose`): ký & xác thực JWT HS256 trong cookie `session_token` (`HttpOnly`, `SameSite=Lax`, `Secure` ở production, hạn 30 ngày) — dùng trong `src/proxy.ts` và API routes.
  - `src/lib/password.ts` (Node-only, dùng built-in `crypto.scryptSync` + `crypto.timingSafeEqual`): băm & kiểm tra mật khẩu.
- **Dynamic Rendering bắt buộc:** Mọi trang/layout và API đọc DB đều khai báo `export const dynamic = 'force-dynamic'` để `next build` trên GitHub Actions (không có DB) luôn thành công.
- **Docker Production-Safe:**
  - `.gitattributes` ép `*.sh text eol=lf` để tránh lỗi CRLF Windows trên Linux Alpine.
  - Runtime stage Alpine cài `openssl` (`apk add --no-cache openssl`) và đóng gói sẵn Prisma CLI + `prisma/migrations` trong image để `docker-entrypoint.sh` chạy `prisma migrate deploy` offline trước `node server.js`.
- **CI/CD phù hợp Azure for Students (\$100 credit):**
  - GitHub Actions chạy `npm test` → `npm run build` → build & push Docker image lên `ghcr.io/<username>/banhangnoibo:latest`.
  - Huy cập nhật revision/image mới trực tiếp trên Azure Portal (tránh lỗi tài khoản sinh viên không có quyền tạo Azure Service Principal/OIDC).
  - Đặt **Azure Budget Alert** ngay khi tạo tài nguyên để kiểm soát credit \$100.

---

## 3. Quy Tắc Nghiệp Vụ & Xử Lý Lỗi Ẩn

### 3.1 Công thức giá bậc thang (1 sản phẩm)
- `quantity` là số nguyên `>= 1`.
- `calculateOrderTotal(quantity)`: `quantity === 1 ? 15_000 : quantity * 10_000` (2 món = `20.000đ`, 3 món = `30.000đ`).
- Cho phép sửa tay `totalAmount` (số nguyên `>= 0`).

### 3.2 Hai chế độ tạo đơn siêu tốc trên điện thoại
1. **`Giao hẹn` (`mode: 'SCHEDULED'`):** Bắt buộc `customerName`, `deliveryAddress`, `scheduledAt`, `quantity`, `totalAmount`, `paymentMethod`, `channel` (`FACEBOOK` / `TIKTOK` / `ZALO`). Trạng thái khởi tạo: `PENDING`.
2. **`Bán trực tiếp` (`mode: 'DIRECT'`):** Ẩn `deliveryAddress` & `scheduledAt`; tự gán `channel = 'DIRECT'`, `status = 'DELIVERED'`, `deliveredAt = now()`, `customerName = 'Khách lẻ'` nếu bỏ trống; `customerPhone` không bắt buộc.

### 3.3 Quản lý 4 thành viên & Phân quyền (RBAC)
- Vì chưa có danh sách 4 thành viên ngay lúc đầu, `prisma/seed.ts` tạo sẵn **4 tài khoản tạm**:
  - `Trưởng nhóm` (`leader@nhom.local`, role `LEADER`)
  - `Thành viên 2` (`tv2@nhom.local`, role `MEMBER`)
  - `Thành viên 3` (`tv3@nhom.local`, role `MEMBER`)
  - `Thành viên 4` (`tv4@nhom.local`, role `MEMBER`)
- **Trưởng nhóm** có hộp thoại **"Thành viên nhóm"** ngay trên web (`PATCH /api/users/[id]`) để đổi Tên, Email, `@telegramUsername` và đặt lại mật khẩu cho cả 4 người bất kỳ lúc nào (kể cả sau khi đã deploy lên Azure).

| Hành động | `MEMBER` | `LEADER` |
| :--- | :---: | :---: |
| Xem toàn bộ đơn, lịch giao, Dashboard, xuất CSV | Có | Có |
| Tạo đơn mới (mặc định gắn mình) | Có | Có (chọn được thành viên bất kỳ) |
| Sửa / Đánh dấu Đã giao / Hủy đơn | Chỉ đơn của mình (`assigneeId === user.id`) | Mọi đơn |
| Xóa vĩnh viễn đơn | Không | Có |
| Cập nhật `@telegramUsername` & đổi mật khẩu cá nhân | Có | Có |
| Đổi tên / email / reset mật khẩu 4 thành viên | Không | Có |

### 3.4 Múi giờ Việt Nam (`Asia/Ho_Chi_Minh`, `UTC+7`)
- Mọi tính toán mốc ngày ("Hôm nay", "Tuần này", "Tháng này", "8h00 sáng"), phân tích chuỗi `datetime-local`, **và mọi hàm định dạng giờ hiển thị trên UI / Telegram** (`formatVnTime`, `formatVnDateTime`) đều ép rõ `timeZone: 'Asia/Ho_Chi_Minh'` để không bị lệch 7 tiếng trên server UTC Azure.

### 3.5 Dashboard & Xuất Excel/CSV an toàn
- **Doanh thu & KPI lọc theo ngày giao thành công (`deliveredAt`)** trong khoảng ngày `UTC+7`; chỉ tính đơn `status = 'DELIVERED'`.
- **CSV Export (`/api/export/orders`):**
  - Bắt đầu bằng UTF-8 BOM `\uFEFF` để Excel Windows hiển thị đúng tiếng Việt.
  - **Chống CSV Formula Injection:** Mọi ô bắt đầu bằng `=`, `+`, `-`, `@`, `\t`, `\r` được thêm tiền tố `'` trước khi bọc dấu ngoặc kép theo chuẩn RFC-4180.

---

## 4. Thiết Kế Cơ Sở Dữ Liệu (PostgreSQL / Prisma 6.19.3)

```mermaid
erDiagram
    USERS ||--o{ ORDERS : "phụ trách (assignee_id)"
    USERS {
        string id PK
        string name
        string email UK
        string password_hash
        enum role "LEADER | MEMBER"
        string telegram_username "nullable"
        datetime created_at
    }
    ORDERS {
        string id PK
        string assignee_id FK
        string customer_name
        string customer_phone "nullable"
        enum channel "FACEBOOK | TIKTOK | ZALO | DIRECT"
        string delivery_address "nullable"
        datetime scheduled_at "nullable"
        int quantity
        int total_amount
        enum payment_method "TRANSFER | COD"
        enum status "PENDING | DELIVERED | CANCELLED"
        string note "nullable"
        datetime delivered_at "nullable"
        datetime reminded_upcoming_at "nullable"
        datetime reminded_overdue_at "nullable"
        datetime created_at
        datetime updated_at
    }
    NOTIFICATION_LOGS {
        string id PK
        string key UK "VD: daily_digest:2026-12-06"
        datetime sent_at
    }
```

### Chỉ mục (Indexes)
- `orders(assignee_id)`
- `orders(status, scheduled_at)`
- `orders(status, delivered_at)` — tối ưu truy vấn Dashboard lọc theo ngày giao thành công.
- `orders(created_at)`

---

## 5. Hợp Đồng API (REST API Contract)

Mọi endpoint (trừ `/api/auth/login`, `/api/health`, `/api/cron/reminders`) bắt buộc có cookie `session_token` hợp lệ (`401` nếu thiếu).

| Method | Endpoint | Mục đích & Quy tắc |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Healthcheck cho Azure (kiểm tra kết nối DB `SELECT 1`). |
| `POST` | `/api/auth/login` | Đăng nhập `{ email, password }` → cookie `session_token` 30 ngày. |
| `POST` | `/api/auth/logout` | Xóa cookie `session_token`. |
| `GET` | `/api/auth/me` | Trả về user hiện tại + danh sách 4 thành viên (`id, name, email, role, telegramUsername`). |
| `PATCH` | `/api/auth/me` | Thành viên tự cập nhật `telegramUsername` hoặc đổi mật khẩu. |
| `PATCH` | `/api/users/[id]` | Chỉ `LEADER` (`403` với `MEMBER`): cập nhật tên, email, `telegramUsername`, hoặc reset mật khẩu thành viên. |
| `GET` | `/api/orders` | Danh sách đơn kèm bộ lọc: `assigneeId`, `paymentMethod`, `status`, `channel`, `dateFrom`, `dateTo`, `q`, `scope=today`. |
| `POST` | `/api/orders` | Tạo đơn (`mode: 'SCHEDULED' \| 'DIRECT'`). Kiểm tra đầu vào & RBAC `assigneeId`. |
| `PATCH` | `/api/orders/[id]` | Cập nhật đơn / đổi trạng thái (`DELIVERED` gán `deliveredAt = now()`, về `PENDING` xóa `deliveredAt`). **Khi `scheduledAt` thay đổi, tự xóa `remindedUpcomingAt = null` và `remindedOverdueAt = null`** để lịch mới vẫn được nhắc lại. `403` nếu `MEMBER` sửa đơn người khác. |
| `DELETE` | `/api/orders/[id]` | Xóa vĩnh viễn đơn — chỉ `LEADER` (`403` với `MEMBER`). |
| `GET` | `/api/dashboard` | KPI nhóm, xếp hạng 4 thành viên (`deliveredOrders`, `totalQuantity`, `totalRevenue`, `codCollected`) và thống kê kênh bán lọc theo **`deliveredAt`**. |
| `GET` | `/api/export/orders` | Xuất CSV UTF-8 BOM + chống Excel formula injection. |
| `POST` | `/api/cron/reminders` | *(Giai đoạn 5)* Chạy chu kỳ quét & gửi Telegram (header `x-cron-secret`). |
| `POST` | `/api/chat` | *(Giai đoạn 6)* Hội thoại Trợ lý AI (`deploy.com`), che SĐT (`***123`), trả `pendingAction` xác nhận trước khi ghi DB. |

---

## 6. Thiết Kế Telegram Nhắc Việc (Giai Đoạn 5) & Trợ Lý AI (Giai Đoạn 6)

### 6.1 Telegram Bot (An toàn mạng & chống trùng lặp)
- Khởi chạy qua `src/instrumentation.ts` với khóa chống nhân đôi khi hot-reload dev (`globalThis.__salesReminderSchedulerStarted`).
- Định dạng tin nhắn `parse_mode: 'HTML'` kèm hàm escape HTML (`&`, `<`, `>`). Nếu thành viên có `telegramUsername` → tag `@username`; nếu không có → in đậm `<b>Tên thành viên</b>`.
- **Rollback khi lỗi mạng:** Khóa nguyên tử `remindedUpcomingAt` / `remindedOverdueAt` (hoặc chèn `NotificationLog`) trước khi gửi Telegram; **nếu gọi Telegram API thất bại, hoàn tác cờ về `null` (hoặc xóa log)** để phút kế tiếp tự thử lại, không bao giờ mất nhắc vĩnh viễn.

### 6.2 Trợ lý AI (`deploy.com` — `deepseek-ai/deepseek-v4.1-flash-1017`)
- **Bước bắt buộc trước khi code GĐ 6:** Chạy smoke-test 1 lệnh với API key thật trong `.env` của Huy để xác nhận endpoint, tên model chính xác và hỗ trợ `tools` (function calling).
- **Bảo vệ dữ liệu khách hàng:** Mọi kết quả tool đọc (`get_today_summary`, `search_orders`) đều **che SĐT chỉ giữ 3 số cuối** (VD `0901234567` → `***567`).
- **Quyền ghi tuyệt đối an toàn:** `propose_create_order` và `propose_mark_delivered` chỉ kiểm tra RBAC + tính giá và trả về `pendingAction` để UI hiện **Thẻ Xác Nhận** (`Xác nhận lưu` / `Bỏ qua`). AI không bao giờ tự ghi DB.

---

## 7. Biến Môi Trường (`.env.example`)

```env
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/sales_internal"
JWT_SECRET="thay-bang-chuoi-bi-mat-toi-thieu-32-ky-tu"

# Giai đoạn 5: Telegram Bot
TELEGRAM_BOT_TOKEN=""
TELEGRAM_CHAT_ID=""
ENABLE_IN_PROCESS_CRON="false"
CRON_SECRET="chuoi-bi-mat-test-cron"

# Giai đoạn 6: AI (deploy.com)
AI_BASE_URL="https://api.deploy.com/api/v1"
AI_API_KEY=""
AI_MODEL="deepseek-ai/deepseek-v4.1-flash-1017"

# Mật khẩu mặc định khi seed 4 tài khoản tạm lần đầu
SEED_DEFAULT_PASSWORD="ChangeMe123!"
```

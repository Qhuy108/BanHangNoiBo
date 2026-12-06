# Hướng Dẫn Triển Khai Lên Azure for Students (\$100 Credit)

Tài liệu này hướng dẫn từng bước đưa ứng dụng **Quản Lý Bán Hàng Nội Bộ** (`sales-app`) lên **Azure Container Apps** + **Azure Database for PostgreSQL Flexible Server** thông qua Docker image trên GitHub Container Registry (`ghcr.io`) của repo `BanHangNoiBo`.

---

## Bước 1: Đặt Cảnh Báo Ngân Sách (Budget Alert)
1. Đăng nhập [Azure Portal](https://portal.azure.com) bằng tài khoản **Azure for Students**.
2. Tìm **Cost Management + Billing** → chọn Subscription **Azure for Students** → **Budgets** → **+ Add**.
3. Đặt ngưỡng cảnh báo (VD: **$25/tháng** hoặc **$50 tổng**, cảnh báo ở mức **50%**, **80%**, **100%** qua email của Huy) để kiểm soát credit \$100.

---

## Bước 2: Tạo Azure Database for PostgreSQL (Flexible Server)
1. Trên Azure Portal, tìm **Azure Database for PostgreSQL flexible servers** → **+ Create**.
2. Chọn thông số tiết kiệm nhất cho nhóm 4 người:
   - **Region:** `Southeast Asia` (Singapore — gần Việt Nam nhất).
   - **Workload type:** `Development` (**Burstable B1ms**, 1 vCore, 2 GiB RAM, Storage 32 GiB).
   - **Authentication:** `PostgreSQL authentication only` → đặt Admin username (VD `pgadmin`) và mật khẩu mạnh.
3. Sang tab **Networking**:
   - Chọn **Public access (allowed IP addresses)**.
   - Tích chọn **Allow public access from any Azure service within Azure to this server**.
   - *(Khuyến nghị)* Bấm **+ Add current client IP address** nếu muốn kết nối trực tiếp từ máy Huy để kiểm tra DB.
4. Bấm **Review + create** → đợi tạo xong → vào **Databases** tạo database tên `sales_internal`.
5. Ghi lại chuỗi kết nối `DATABASE_URL` dạng:
   ```text
   postgresql://pgadmin:<MAT_KHAU>@<TEN_SERVER>.postgres.database.azure.com:5432/sales_internal?sslmode=require
   ```
   *(Lưu ý: nếu mật khẩu có ký tự đặc biệt như `@`, `#`, `/`, phải URL-encode hoặc đặt mật khẩu chỉ gồm chữ và số).*

---

## Bước 3: Đẩy Code Lên GitHub (`BanHangNoiBo`) & Lấy Link Docker Image
1. Sau khi Huy cho phép `git push` lên repo `BanHangNoiBo`, vào tab **Actions** trên GitHub kiểm tra workflow **`CI & Docker Image (GHCR)`** chạy xanh cả 2 job (`verify` và `docker`).
2. Vào trang chính repo `BanHangNoiBo` → cột phải mục **Packages** → bấm vào package **`banhangnoibo`**.
   - **Cách nhanh nhất (nếu chấp nhận image công khai — không chứa mật khẩu/env vì mọi bí mật nằm ở Azure):** vào **Package settings** → **Change visibility** → **Public** (không lo hết hạn token khi Azure kéo image). *(Lưu ý: chỉ public Docker image đã build; repo mã nguồn `BanHangNoiBo` vẫn để Private bình thường nếu muốn.)*
   - **Cách giữ Package Private:** trên GitHub → **Settings** → **Developer settings** → **Personal access tokens** → **Tokens (classic)** → tạo token chỉ tích quyền **`read:packages`**, lưu token đó để nhập vào Azure ở Bước 4.
3. Image URL sẽ có dạng:
   ```text
   ghcr.io/<github-username-viet-thuong>/banhangnoibo:latest
   ```

---

## Bước 4: Tạo Azure Container Apps (`minReplicas = 1`)
1. Trên Azure Portal, tìm **Container Apps** → **+ Create** → **Container App**.
2. Tab **Basics**:
   - **Region:** `Southeast Asia`.
   - **Container Apps Environment:** tạo mới (mặc định Workload profiles Consumption).
3. Tab **Container**:
   - Bỏ tích *Use quickstart image*.
   - **Image source:** `Docker Hub or other registries`.
   - **Image type:** `Private` (nếu dùng token GHCR) hoặc `Public` (nếu đã đổi package visibility sang Public).
   - **Registry login server:** `ghcr.io`.
   - *(Nếu Private)* **Username:** `<github-username>`, **Password:** `<Classic PAT read:packages>`.
   - **Image and tag:** `<github-username-viet-thuong>/banhangnoibo:latest`.
   - **CPU & Memory:** `0.25 vCPU` · `0.5 GiB` (hoặc `0.5 vCPU` · `1.0 GiB`).
   - Kéo xuống phần **Secrets & Environment variables** *(nên lưu các khóa nhạy cảm vào mục **Secrets** của Container App rồi tham chiếu qua `secretref` thay vì gõ trực tiếp dạng plain text)*:
     - **Secrets nên tạo:**
       - `database-url` = chuỗi kết nối PostgreSQL ở Bước 2 (có `?sslmode=require`)
       - `jwt-secret` = chuỗi bí mật ngẫu nhiên dài ít nhất 32 ký tự
       - `seed-default-password` = mật khẩu tạm mạnh (tối thiểu 8 ký tự) cho lần đăng nhập đầu
     - **Environment variables:**
       - `DATABASE_URL` → reference secret `database-url`
       - `JWT_SECRET` → reference secret `jwt-secret`
       - `AUTO_SEED_IF_EMPTY` = `true` *(để tự tạo 4 tài khoản mẫu ở lần khởi động đầu tiên)*
       - `SEED_DEFAULT_PASSWORD` → reference secret `seed-default-password`
       - `ENABLE_IN_PROCESS_CRON` = `false` *(sẽ bật sang `true` ở Giai đoạn 5)*
       - **Tuyệt đối KHÔNG đặt `COOKIE_SECURE=false`** trên Azure (mặc định production bật `Secure=true` cho HTTPS).
       - **Cảnh báo bảo mật:** Không commit `.env`, chuỗi `DATABASE_URL`, token GHCR hay API key lên GitHub hoặc gửi qua nhóm chat.
4. Tab **Ingress**:
   - **Ingress:** `Enabled`
   - **Ingress traffic:** `Accepting traffic from anywhere`
   - **Target port:** `3000`
5. Bấm **Review + create** → tạo xong vào mục **Application → Scale** → bấm **Edit and deploy**:
   - Đặt **Min replicas = `1`**, **Max replicas = `1`** (để container không ngủ đông khi bật lịch nhắc Telegram ở Giai đoạn 5).

---

## Bước 5: Kiểm Tra 4G & Đổi Thông Tin 4 Thành Viên Thật
1. Mở đường dẫn HTTPS của Container App (`https://<ten-app>.<region>.azurecontainerapps.io`) bằng **4G trên điện thoại của 4 thành viên**.
2. Đăng nhập tài khoản Trưởng nhóm (`leader@nhom.local` + mật khẩu đã đặt ở `SEED_DEFAULT_PASSWORD`).
3. Bấm vào nút tên góc phải trên → tab **Thành viên (4)** → đổi Tên, Email, `@telegramUsername` và đặt mật khẩu mới cho cả 4 bạn.
4. Quay lại Azure Portal → Container App → **Revision / Containers** → **đổi `AUTO_SEED_IF_EMPTY` thành `false`** (và xóa hoặc thay `SEED_DEFAULT_PASSWORD`), bấm Save để tạo revision sạch.

---

## Bước 6: Cập Nhật Bản Mới Khi Xong Giai Đoạn 5 (Telegram) & Giai Đoạn 6 (AI)
1. Sau khi `git push` code mới lên GitHub và đợi workflow **`CI & Docker Image (GHCR)`** chạy xong:
2. Vào Azure Portal → Container App → **Application → Revisions and replicas** → bấm **Create new revision** (hoặc **Containers → Edit and deploy**).
3. Giữ nguyên tag `ghcr.io/<username>/banhangnoibo:latest` (hoặc đổi sang tag `:sha-...` mới nhất trên GHCR để ép Azure kéo image mới chắc chắn 100%), bổ sung các khóa bí mật mới vào mục **Secrets** rồi tham chiếu sang **Environment variables** (`TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `ENABLE_IN_PROCESS_CRON="true"`, `AI_API_KEY`...) rồi bấm **Create**.

# Chính sách bảo mật

**Ngày hiệu lực:** 2026-11-27  
**Ứng dụng:** {{BRAND_NAME}}

## 1. Tổng quan

{{BRAND_NAME}} ("chúng tôi" hoặc "Nền tảng") cung cấp không gian quản trị doanh nghiệp, bán hàng đa kênh, kho vận, kế toán và quản trị nội dung đa ngôn ngữ. Chính sách bảo mật này giải thích cách chúng tôi thu thập, sử dụng, lưu trữ và bảo vệ thông tin khi bạn truy cập ứng dụng web, các cổng đối tác hoặc đăng nhập bằng Google OAuth 2.0 / OIDC.

## 2. Thông tin chúng tôi thu thập

### 2.1 Thông tin tài khoản & xác thực
- **Dữ liệu hồ sơ:** Họ tên, địa chỉ email, vai trò được phân quyền (`root`, `admin`, `staff`, `customer` hoặc `supplier`) và mã thực thể/đối tác liên kết.
- **Đăng nhập Google (OAuth 2.0):** Khi xác thực qua Google, hệ thống chỉ yêu cầu các quyền tối thiểu (`openid`, `email`, `profile`) để xác minh danh tính và đối chiếu với tài khoản đã được cấp phép.
- **Thông tin xác thực:** Mật khẩu cục bộ không bao giờ được lưu dạng văn bản thuần; toàn bộ mật khẩu được băm bằng thuật toán `scrypt` có muối ngẫu nhiên và so khớp theo thời gian hằng.

### 2.2 Dữ liệu vận hành & kinh doanh
- Đơn hàng, đơn nhập hàng, biến động tồn kho, hóa đơn, yêu cầu liên hệ, sản phẩm và tài nguyên nội dung được tạo hoặc quản lý trong các không gian làm việc được cấp quyền.

### 2.3 Xử lý cục bộ & AI trên thiết bị
- Các tùy chọn giao diện (chế độ sáng/tối, màu nhấn, bố cục thanh điều hướng, độ rộng nội dung) được lưu cục bộ trên trình duyệt (`localStorage`).
- Khi kích hoạt tính năng **AI cục bộ trên Chrome (Built-in AI)**, quá trình tóm tắt, dịch thuật hoặc gợi ý nội dung được thực hiện trực tiếp trên thiết bị của người dùng mà không gửi dữ liệu lên máy chủ bên thứ ba.

### 2.4 Nhật ký kỹ thuật & bảo mật
- Mã truy vết yêu cầu (`X-Request-Id`), siêu dữ liệu giới hạn tần suất theo IP và nhật ký kiểm toán (`AuditLog`) phục vụ giám sát bảo mật và tuân thủ vận hành.

## 3. Mục đích sử dụng thông tin

Chúng tôi sử dụng thông tin thu thập được chỉ nhằm mục đích:
1. Xác thực người dùng và thực thi kiểm soát truy cập theo vai trò (RBAC).
2. Vận hành các quy trình kinh doanh (POS, xử lý đơn hàng, mua hàng từ nhà cung cấp, cổng khách hàng và xuất bản CMS).
3. Duy trì an toàn hệ thống, ngăn chặn truy cập trái phép và khắc phục sự cố vận hành.
4. Gửi thông báo giao dịch (email hoặc Web Push) khi quản trị viên cấu hình rõ ràng.

## 4. Chính sách dữ liệu người dùng Google API Services

Việc {{BRAND_NAME}} sử dụng và chuyển giao thông tin nhận từ Google APIs tuân thủ nghiêm ngặt **Google API Services User Data Policy**, bao gồm các yêu cầu **Limited Use**:
- Chúng tôi **không** bán dữ liệu người dùng Google cho bên thứ ba.
- Chúng tôi **không** sử dụng dữ liệu người dùng Google cho quảng cáo mục tiêu, môi giới dữ liệu hay huấn luyện mô hình AI.
- Token OAuth và khóa tích hợp được mã hóa ở tầng máy chủ (`AES-256-GCM`) và tuyệt đối không xuất hiện trong mã nguồn phía trình duyệt.

## 5. Chia sẻ dữ liệu & Nhà cung cấp hạ tầng

Chúng tôi không chia sẻ dữ liệu cá nhân cho bên thứ ba ngoại trừ:
- Các nhà cung cấp hạ tầng hợp lệ do quản trị viên hệ thống của bạn chủ động cấu hình (như MongoDB để lưu trữ cơ sở dữ liệu, Cloudinary/S3 để lưu trữ media, hoặc SMTP để gửi email giao dịch).
- Khi có yêu cầu bắt buộc theo quy định pháp luật hiện hành.

## 6. Lưu trữ dữ liệu & Quyền của bạn

- Dữ liệu tài khoản và vận hành được lưu giữ trong suốt thời gian không gian làm việc của tổ chức hoạt động hoặc theo thời hạn lưu trữ kế toán/kiểm toán bắt buộc.
- Bạn có thể yêu cầu xem, chỉnh sửa, xuất hoặc xóa dữ liệu tài khoản cá nhân bằng cách liên hệ quản trị viên qua **{{CONTACT_EMAIL}}**.

## 7. Biện pháp bảo mật

Hệ thống áp dụng các chuẩn bảo mật hiện hành bao gồm mã hóa đường truyền TLS, mã hóa khóa tích hợp bằng `AES-256-GCM`, tách biệt chặt ranh giới Client/Server, thiết lập HTTP Security Headers (`X-Content-Type-Options: nosniff`, `Referrer-Policy`) và giới hạn tần suất theo IP.

## 8. Liên hệ

Nếu bạn có thắc mắc về Chính sách bảo mật hoặc việc xử lý dữ liệu Google OAuth, vui lòng liên hệ:
- **Tổ chức:** {{BRAND_NAME}}
- **Email:** {{CONTACT_EMAIL}}

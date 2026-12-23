# Đặc Tả Thiết Kế UI/UX & Quy Chuẩn Frontend Module Chat (`chat-design.md`)

> **Dự án thiết kế gốc trên Google Stitch**: https://stitch.withgoogle.com/projects/10381565573822297518  
> **Design System Asset**: `assets/1890550738009601073` (*Project Go Design System*)  
> **Áp dụng cho**: Frontend `growth-lab-fe` (`Next.js 16.3.8`, `React 19`, `Tailwind CSS v4`, `Radix UI`, `Lucide`, `Vinext / Cloudflare Workers`)  
> **Đồng bộ với Backend**: `be_go/docs/chat/chat-dev-rules.md`, `chat-decisions-adr.md`, `chat-mongodb-schema.md`, `chat-channel-api.md`, `chat-group-api.md`, `chat-websocket-and-ops.md`

---

## 1. Danh Mục 6 Màn Hình Chuẩn Trên Stitch (Single Source of Truth)

Toàn bộ giao diện Module Chat đã được tinh chỉnh và dọn sạch trên Stitch, gồm đúng **6 màn hình chuẩn** chia theo 3 hàng:

| Hàng | STT | Màn hình | Stitch Screen ID | Vai trò thiết kế |
|---|---|---|---|---|
| **Hàng 1** | **01** | **Chat Cá Nhân 1–1 (`Nhật Tiến`)** | `7734736749ee4f9190daa9473a09d54d` | Chat 1–1 phạm vi toàn hệ thống Go (`projectId = null`), bong bóng chat 2 phía, Header 3 nút, hộp nhập card bo tròn |
| **Hàng 2** | **02** | **Group Chat (`Nhóm Frontend-API`)** | `95c8348e6054435dabec4bb7f762f340` | Chat nhóm thuộc Project, bong bóng chat 2 phía, Drawer bật/tắt phê duyệt + duyệt `CHỜ DUYỆT` + chỉ có `GROUP ADMIN` & `MEMBER` |
| **Hàng 2** | **03** | **Modal Chuyển Quyền Admin Group** | `8f87a5bcfb834c008fdd0c9079d2096d` | Popup bắt buộc chọn người kế nhiệm trước khi Group Admin duy nhất rời nhóm (`400 ADMIN_TRANSFER_REQUIRED`) |
| **Hàng 3** | **04** | **Channel Hoạt Động (`#sprint-3-channel`)** | `d5521095831e48a78d7a099795c276da` | Bảng đăng bài kiểu Microsoft Teams / Facebook: nút `+ Đăng bài` trên Header, menu `•••` (`Sửa`/`Thu hồi`), UI `React · Comment · Share` |
| **Hàng 3** | **05** | **Popup Tạo Bài Đăng Mới (`#sprint-3-channel`)** | `160fc540ff0e496d80b0600de9d32ce2` | Modal tạo bài đăng mới vào Channel (chọn phân loại bài, nhập tiêu đề + nội dung tối đa `5.000` ký tự) |
| **Hàng 3** | **06** | **Channel Đã Lưu Trữ (`#sprint-2-retro`)** | `1be62645dd084d76afae55e8d62bc17c` | Trạng thái Read-Only sau khi archive Channel (`409` nếu ghi): banner cảnh báo đầu feed + nút `Khôi phục Channel` cho `OWNER` |

---

## 2. Kiến Trúc Điều Hướng & Bố Cục Khung (`AppShell` Integration)

### 2.1. Cấu trúc Sidebar Trái (`240px` — Mở rộng từ `src/components/layout/app-shell.tsx`)
Thiết kế giữ nguyên 100% khung Workspace hiện có của Project Go và mở rộng cây điều hướng theo đúng quyết định `D01` (Hybrid):

```text
WORKSPACE
├── Tổng quan (/overview)
├── Tin nhắn (/chat)                                <-- Unified Global Chat Hub (tab: Tất cả / Cá nhân / Nhóm / Channel)
└── ⌄ Dự án
    ├── Tất cả dự án (/projects)
    └── [GO] GO-PROJECT  [⌄ nút mở rộng cây phòng của Project]
        ├── CHANNEL                                [+] (Chỉ hiển thị nút + khi user là Project OWNER)
        │   ├── # General                          (Mặc định của Project)
        │   ├── # sprint-3-channel
        │   └── [Archive] Lưu trữ (<N>)            <-- Mở danh sách Channel archived (?archived=true)
        └── GROUP CHAT                             [+] (Mọi active member của Project đều tạo được)
            ├── Nhóm chung
            └── Team Daily Standup
```

**Quy tắc tương tác Sidebar & Route Next.js thực tế (`app/(workspace)/`)**:
1. **Left Sidebar gọn (`Tin nhắn` đơn nhất)**: Toàn bộ không gian ngoài dự án (Chat cá nhân 1–1, Nhóm ngoài dự án, Global Channel) được gom vào 1 mục **`Tin nhắn`** (`/chat` — giao diện kiểu Zalo/Messenger đọc snapshot `lastActivity` từ BE với các tab lọc `Tất cả / Cá nhân / Nhóm / Channel`). Đường dẫn `/channels` tự động chuyển hướng về `/chat?tab=channel`.
2. **Nhấn vào tên Project (`GO-PROJECT`)**: điều hướng vào trang dự án (`/projects/[projectId]/summary`), còn **nhấn vào icon mũi tên dropdown (`⌄`) cạnh tên Project** đóng/mở 2 phân mục con `CHANNEL` và `GROUP CHAT` của dự án đó.
3. **Định tuyến URL rõ ràng**:
   - Unified Global Hub & Chat 1–1 toàn Go: `/chat` và `/chat/[roomId]`.
   - Global Group & Global Channel: `/chat/groups/[groupId]` và `/channels/[channelId]`.
   - Project Group: `/projects/[projectId]/chat-groups/[groupId]`.
   - Project Channel: `/projects/[projectId]/channels` và `/projects/[projectId]/channels/[channelId]` *(hỗ trợ query `?postId=<uuid>` để nhảy & highlight tới bài viết gốc khi bấm từ thẻ chia sẻ)*.
4. **Chế độ Full-Height trong `AppShell`**:
   - Hiện tại `<main>` trong [`app-shell.tsx`](../../src/components/layout/app-shell.tsx) bọc `children` bằng `max-w-[1680px] p-4 sm:p-6`.
   - Khi `pathname` khớp các route Chat/Channel (`/chat/**`, `/channels/**`, `/projects/*/chat-groups/**`, `/projects/*/channels/**`), `AppShell` chuyển vùng `<main>` sang **full-bleed chiều cao cố định**: `h-[calc(100dvh-var(--spacing-topbar))] overflow-hidden p-0` để 2 cột (Khung chính giữa + Drawer thông tin phải) cuộn độc lập bên trong mà không sinh thanh cuộn kép.

### 2.2. Bố cục 3 cột khi mở phòng Chat / Channel
| Cột | Kích thước | Thành phần bên trong |
|---|---|---|
| **Cột 1 — Left Sidebar** | `w-sidebar` (`240px`), thu gọn `w-sidebar-collapsed` (`64px`), ẩn dạng drawer trên `< 1024px` (`lg`) | Brand header `56px`, cây `Dự án` (`CHANNEL`, `GROUP CHAT`), cây `Chat cá nhân`, footer `Cài đặt` / `Device sessions` / `Thu gọn` |
| **Cột 2 — Khu vực chính** | `flex-1 min-w-0 flex flex-col h-full` | **Room Header** cố định (`64px`) + **Vùng cuộn nội dung** (`flex-1 overflow-y-auto bg-canvas`) + **Hộp nhập tin nhắn** cố định đáy *(chỉ có ở DM & Group)* |
| **Cột 3 — Right Info Drawer** | `w-[340px] shrink-0 border-l border-default bg-surface` *(trên màn `< 1280px` mở dạng slide-over overlay)* | Header `Thông tin đoạn chat` (`64px`) + danh sách thẻ thông tin/thành viên cuộn dọc + thanh nút quản trị cố định dưới đáy |

---

## 3. Ánh Xạ Design Tokens & Quy Chuẩn Icon

### 3.1. Design Tokens Màu & Bo Góc (CẤM Hardcode Mã Màu Hex Trong Code FE!)

> **Quy tắc bắt buộc từ [`fe_go/README.md`](../../README.md)**: Stitch dùng mã hex tường minh để dựng prototype độc lập, nhưng khi code vào `fe_go`, **mọi component bắt buộc dùng semantic class của Tailwind CSS v4 đã khai báo trong [`app/globals.css`](../../app/globals.css)** để tự động tương thích cả **Light Mode** lẫn **Dark Mode (`[data-theme="dark"]`)**.

| Màu trên Stitch Prototype | CSS Variable (`app/globals.css`) | Class Tailwind v4 bắt buộc dùng trong JSX | Ngữ cảnh sử dụng |
|---|---|---|---|
| `#f7f8fa` | `var(--bg-canvas)` | `bg-canvas` | Nền luồng tin nhắn DM/Group, nền feed bài đăng Channel, nền thẻ tóm tắt phụ |
| `#ffffff` | `var(--bg-surface)` | `bg-surface` | Nền Sidebar, Topbar, Header phòng, bong bóng tin người khác, Post Card, Drawer, Modal |
| `#f1f3f6` | `var(--bg-subtle)` | `bg-subtle` | Hover dòng menu, badge `MEMBER`, pill mốc ngày, vùng comment |
| `#dfe3e8` | `var(--border-default)` | `border-default` | Mọi đường viền `1px` của Card, Sidebar, Header, Bubble, Input |
| `#172b4d` | `var(--text-primary)` | `text-primary` | Tiêu đề phòng, tên người gửi, tiêu đề & nội dung bài đăng/tin nhắn nhận |
| `#596579` | `var(--text-secondary)` | `text-secondary` | Timestamp, phụ đề, bộ đếm `0 / 5000`, placeholder, nhãn phụ |
| `#0c66e4` / hover `#0055cc` | `var(--brand-primary)` | `bg-brand`, `hover:bg-brand-hover`, `text-brand`, `border-brand` | Bong bóng tin **do chính mình gửi**, nút `Gửi` / `+ Đăng bài`, toggle ON, badge số tin chưa đọc, thanh vạch trái item active |
| `#ffffff` *(trên nền brand)* | `var(--on-brand)` | `text-on-brand` | Chữ trắng bên trong bong bóng tin của mình, chữ nút `Gửi` / `Đăng bài`, số trong badge chưa đọc |
| `#e9f2ff` & `#0747a6` | `var(--brand-soft)` / `var(--brand-strong)` | `bg-brand-soft text-brand-strong` | Mục đang active trên Sidebar, nút `Thông tin` (`Info`) đang mở, badge `OWNER` / `GROUP ADMIN` / `CHANNEL · GO-PROJECT`, dải `THÔNG BÁO DỰ ÁN` |
| `#1f845a` / `#dcfff1` | `var(--success)` / `var(--success-soft)` | `bg-success`, `text-success`, `bg-success-soft` | Chấm tròn `Realtime` / `Đang hoạt động`, nút `Duyệt` thành viên Group |
| `#b65c02` / `#fff3d6` | `var(--warning)` / `var(--warning-soft)` | `bg-warning`, `text-warning`, `bg-warning-soft` | Badge `ĐÃ LƯU TRỮ (ARCHIVED)`, `Cần xử lý`, thẻ cảnh báo Read-Only của Channel lưu trữ |
| `#c9372c` / `#ffebe6` | `var(--danger)` / `var(--danger-soft)` | `bg-danger text-on-danger`, `bg-danger-soft text-danger` | Nút `Chuyển quyền & Rời nhóm` (đỏ đặc), nút `Từ chối` / `Lưu trữ Channel` / item `Thu hồi` (đỏ nhạt), viền tin gửi lỗi |
| `rgba(9, 30, 66, 0.48)` | `var(--overlay)` | `bg-overlay` | Nền tối mờ phía sau Modal `Tạo bài đăng mới` & `Chuyển quyền Admin` |
| `6px` / `8px` / `12px` | `--radius-control` / `--radius-card` / `--radius-modal` | `rounded-control`, `rounded-card`, `rounded-modal` | Bo góc nút/badge (`control`), card/input (`card`), hộp thoại modal (`modal`) |

**Tái sử dụng UI Primitives có sẵn trong `src/components/ui/`**:
- Dùng trực tiếp [`Button`](../../src/components/ui/button.tsx), [`Avatar`](../../src/components/ui/avatar.tsx), [`Badge`](../../src/components/ui/badge.tsx), [`Dialog`](../../src/components/ui/dialog.tsx), [`DropdownMenu`](../../src/components/ui/dropdown-menu.tsx) *(cho menu `•••` trên bài đăng Channel)*, [`Select`](../../src/components/ui/select.tsx), [`Skeleton`](../../src/components/ui/skeleton.tsx), [`EmptyState`](../../src/components/ui/empty-state.tsx), [`Tooltip`](../../src/components/ui/tooltip.tsx).

### 3.2. Quy Chuẩn Bộ Icon (`lucide-react` Line Icons — Cấm dùng Emoji làm UI Icon)

> **Quy tắc bắt buộc**: **Tuyệt đối không dùng Unicode hoặc color emoji** (như `🔍`, `📌`, `🗃`, `🔒`, `👍`, `💬`, `↗`, `➤`, `✓✓`, `⚙`...) làm icon cho nút bấm, menu, thanh công cụ hay thẻ giao diện. Mọi UI icon trong Module Chat **bắt buộc sử dụng line/outline SVG icon từ thư viện `lucide-react`** (`^1.56.0` đã cài sẵn trong [`package.json`](../../package.json)), đồng bộ 100% với các màn hình hiện tại của `fe_go` (như [`app-shell.tsx`](../../src/components/layout/app-shell.tsx)):
> - **Kích thước chuẩn**: `size-4` (`16px`) cho nút header/toolbar/button; `size-[18px]` (`18px`) cho mục Sidebar; `size-3.5` (`14px`) cho trạng thái nhỏ/caption.
> - **Màu sắc & Accessibility**: Kế thừa `currentColor` qua class semantic (`text-secondary`, `text-brand`, `text-brand-strong`, `text-danger`, `text-success`) để tự động đổi màu theo Light/Dark theme; luôn gắn `aria-hidden="true"` khi icon đi kèm text hoặc đặt `aria-label` rõ ràng nếu là icon-only button.
> - **Ngoại lệ Unicode Emoji**: Emoji Unicode được dùng trong **nội dung tin nhắn / bài đăng** do người dùng nhập hoặc chèn qua `ChatEmojiPicker` (`D13`) và **6 biểu cảm phản hồi (reaction)** (`👍 ❤️ 😂 😮 😢 😡`) trên bài đăng/tin nhắn (`D16`), không dùng thay cho UI chrome/nút điều khiển điều hướng.

**Bảng ánh xạ `lucide-react` chuẩn cho Module Chat**:

| Thành phần giao diện | Component `lucide-react` bắt buộc dùng | Kích thước & Class đề xuất |
|---|---|---|
| Tìm kiếm trong phòng | `Search` | `size-4 text-secondary` |
| Ghim tin nhắn | `Pin` | `size-4 text-secondary` |
| Mở / đóng Drawer Thông tin | `Info` | `size-4 text-brand-strong` (khi active) |
| Mục Channel đã lưu trữ | `Archive` | `size-4 text-secondary` |
| Biểu tượng Channel | `Hash` | `size-4 text-brand` |
| Biểu tượng Group Chat | `Users` | `size-4 text-brand` |
| Biểu tượng Chat cá nhân (Sidebar) | `MessageCircle` | `size-[18px] text-secondary` |
| Tạo mới / Đăng bài | `Plus` | `size-4` |
| Bộ chọn Emoji / Mention / Code / Đính kèm (Composer) | `Smile`, `AtSign`, `Code2`, `Paperclip` | `size-4 text-secondary` |
| Nút Gửi tin nhắn | `SendHorizontal` | `size-4 text-on-brand` |
| Biểu tượng bảo mật nội bộ đáy Composer | `Lock` | `size-3.5 text-success` |
| Trạng thái tin nhắn đã gửi | `CheckCheck` | `size-3.5 text-brand` |
| Menu 3 chấm bài đăng Channel | `MoreHorizontal` | `size-4 text-secondary` |
| Sửa / Thu hồi bài đăng hoặc tin nhắn | `Pencil`, `RotateCcw` | `size-4` (`text-primary` / `text-danger`) |
| Cụm tương tác bài đăng (UI v2): Thích / Bình luận / Chia sẻ | `ThumbsUp`, `MessageSquare`, `Share2` | `size-4` |
| Xác nhận thành công / Duyệt | `CircleCheck` | `size-4` (`text-brand` hoặc `text-success`) |
| Cảnh báo Archive / Chuyển quyền Admin | `ShieldAlert` | `size-4 text-warning` |
| Đóng modal / đóng Drawer / xóa thành viên | `X` | `size-4` |

---

## 4. Đặc Tả Chi Tiết Từng Chế Độ Giao Diện

### 4.1. Chế độ 1 & 2 — Chat Cá Nhân 1–1 (`77347367...`) & Group Chat (`95c8348e...`)
Hai chế độ hội thoại trực tiếp này **đồng bộ 100%** về Header thao tác, bong bóng tin nhắn 2 chiều và hộp soạn thảo:

1. **Header phòng (`h-16 px-5 border-b border-default bg-surface flex items-center justify-between`)**:
   - **Bên trái**:
     - *Chat 1–1*: `Avatar` người đối diện kèm chấm xanh online + tên hiển thị + badge `Chat cá nhân 1–1` + dòng phụ `● Đang hoạt động · Không thuộc dự án nào`.
     - *Group Chat*: Hộp icon nhóm `bg-brand-soft text-brand` + tên nhóm + badge `GROUP · <PROJECT_KEY>` + dòng phụ `<N> thành viên · Bật/Tắt phê duyệt tham gia · ● Realtime`.
   - **Bên phải *(cụm 3 nút dùng line icon `lucide-react`, luôn `whitespace-nowrap shrink-0`)*:**
     1) Nút icon `Search` *(Tìm kiếm trong đoạn chat)*
     2) Nút icon `Pin` *(Ghim tin nhắn)*
     3) Nút bật/tắt Drawer `Info` kèm nhãn `Thông tin` (khi mở Drawer: `bg-brand-soft text-brand-strong`)

2. **Luồng tin nhắn 2 chiều (`Two-Sided Message Stream`)**:
   - **Mốc ngày căn giữa**: pill `bg-surface border border-default text-secondary text-[11px] font-semibold rounded-full px-3 py-1`.
   - **Thông báo hệ thống căn giữa** *(vd: thành viên mới vào nhóm, mở đầu DM)*: pill mảnh `bg-surface/80 border border-default text-secondary text-xs rounded-full px-3.5 py-1`.
   - **Tin nhắn do CHÍNH MÌNH gửi (`senderAccountId === currentAccount.id`) — CĂN PHẢI (`items-end`)**:
     - Không lặp lại avatar của mình.
     - Dòng meta nhỏ phía trên bên phải: `Bạn` (+ badge `GROUP ADMIN` nếu ở Group) + `HH:mm` (+ `· (đã chỉnh sửa)` nếu `editedAt != null`).
     - Bong bóng nền thương hiệu: `bg-brand text-on-brand rounded-2xl rounded-tr-sm px-4 py-2.5 max-w-[70%] text-sm whitespace-pre-wrap break-words`.
     - Khi hover vào tin nhắn của chính mình (chưa bị thu hồi): hiện thanh thao tác nổi bên trái bong bóng (`whitespace-nowrap shrink-0`) gồm **`Sửa`** | **`Thu hồi`**.
     - Dòng trạng thái nhỏ phía dưới bên phải theo state machine gửi tin:
       - `SENDING`: `Đang gửi...` (`text-secondary`)
       - `SENT`: icon `CheckCheck` (`size-3.5 text-brand`) kèm nhãn `Đã gửi` (`text-brand`)
       - `FAILED`: viền đỏ + `Gửi thất bại` (`text-danger`) kèm nút **`Thử lại`** (gửi lại **giữ nguyên `clientMessageId` cũ** theo `D11`!).
   - **Tin nhắn từ NGƯỜI KHÁC — CĂN TRÁI (`items-start`)**:
     - `Avatar` tròn màu đặc bên trái + tên người gửi (+ badge `GROUP ADMIN` / `MEMBER` ở Group) + `HH:mm` (+ `· (đã chỉnh sửa)`).
     - Bong bóng nền trắng: `bg-surface border border-default text-primary rounded-2xl rounded-tl-sm px-4 py-2.5 max-w-[75%] text-sm whitespace-pre-wrap break-words`.
   - **Tin nhắn đã thu hồi 2 phía (`revoked === true` / `revokedAt != null`)**:
     - Cả hai phía đều thay nội dung bằng hộp nét đứt `bg-subtle border border-dashed border-default text-secondary italic rounded-2xl px-3.5 py-2 text-[13px]`: *"Tin nhắn này đã được thu hồi"*.

3. **Hộp nhập tin nhắn đồng bộ (`Synced Composer Card`)**:
   - Đặt trong vùng đáy `border-t border-default bg-canvas px-5 py-3`.
   - **Một thẻ bo tròn duy nhất** (`bg-surface border border-default rounded-modal shadow-card px-4 pt-3 pb-2.5`):
     - Bên trên: `<textarea>` **hoàn toàn không viền trong** (`border-0 outline-none ring-0 bg-transparent w-full resize-none min-h-[44px] max-h-40 text-sm text-primary placeholder:text-secondary`), tự giãn chiều cao theo dòng.
     - Hàng công cụ **nằm bên trong thẻ** ở dưới:
       - Trái: 4 nút icon (`Smile` Emoji, `AtSign` `@`, `Code2` `<>`, `Paperclip` Đính kèm).
       - Phải: bộ đếm ký tự `font-mono text-xs` (`<codePointCount> / 5000`, chuyển `text-danger` khi `> 5000`) + nút **`Gửi`** kèm icon `SendHorizontal` ở bên phải chữ.
   - **Dòng gợi ý phía dưới thẻ**:
     - Trái: `Nhấn [Enter] để gửi, [Shift + Enter] để xuống dòng` (`Enter` gửi ngay, `Shift + Enter` xuống dòng).
     - Phải: icon ổ khóa `text-success` + *"Mã hoá đầu cuối trong nội bộ dự án"*.

4. **Right Info Drawer khác nhau theo ngữ cảnh**:
   - *Chat 1–1*: Hồ sơ đối phương (`Avatar` lớn, tên, email, trạng thái hoạt động), danh sách `DỰ ÁN THAM GIA CHUNG`, và 3 tiện ích (`Tìm kiếm trong đoạn chat`, `Đánh dấu đã đọc tất cả`, `Tắt thông báo đoạn chat`).
   - *Group Chat*:
     - Thẻ tóm tắt nhóm (`Tên nhóm`, `Thuộc dự án`, số thành viên chính thức & số chờ duyệt).
     - Thẻ công tắc **`Phê duyệt thành viên mới`** (`requireApproval` — chỉ `GROUP ADMIN` bấm đổi được; `MEMBER` thấy trạng thái chỉ đọc).
     - Thẻ **`CHỜ DUYỆT (<N>)`** *(hiển thị cho `GROUP ADMIN` khi có `PENDING_APPROVAL`)*: mỗi dòng có người được mời, người mời, thời gian, nút **`Duyệt`** (`bg-success text-on-brand`) và **`Từ chối`** (`bg-danger-soft text-danger`).
     - Thẻ **`THÀNH VIÊN (<N>)`** + nút `+ Thêm` *(mọi thành viên active đều thêm được người cùng Project)*: chỉ hiển thị 2 loại badge **`GROUP ADMIN`** và **`MEMBER`** (**tuyệt đối không có `VIEWER`** ở Group). Chỉ `GROUP ADMIN` mới thấy nút xóa thành viên khác.
     - Thanh đáy cố định: **`Chuyển quyền Admin & Rời nhóm`** (nếu là Admin duy nhất còn thành viên khác thì mở **Modal `8f87a5bc...`** bắt chọn người kế nhiệm trước khi rời; nếu là `MEMBER` thường thì hiện **`Rời nhóm`**). *(Đã bỏ hẳn `Tạo Channel từ Group` theo quyết định `D05`.)*

---

### 4.2. Chế độ 3 — Project Channel (`#sprint-3-channel` `d5521095...`, Popup `160fc540...` & Lưu trữ `1be62645...`)
Channel được thiết kế đúng bản chất **Bảng đăng bài & thông báo dự án kiểu Microsoft Teams / Facebook** (không phải khung chat 2 chiều):

1. **Channel Header (`h-16 px-5 border-b border-default bg-surface`)**:
   - Trái: hộp `#`, tên `# <channel-name>`, badge `CHANNEL · <PROJECT_KEY>`, phụ đề 1 dòng `Kênh thông báo · ● Realtime` (`whitespace-nowrap`).
   - Phải *(luôn nằm gọn trên 1 dòng, `whitespace-nowrap shrink-0`)*:
     - Nút chính **`+ Đăng bài`** (`Button variant="primary" size="sm"` — ẩn nếu user là `VIEWER` hoặc khi Channel đã lưu trữ).
     - Nút icon `Search` *(lucide-react)*.
     - Nút `Info` kèm nhãn `Thông tin`.
     - Nút **`Pin` (Bài đã ghim)** *(Phiên 2 — `D18`: mọi thành viên xem danh sách tối đa 5 bài ghim; chỉ Project `OWNER` hoặc Global Channel `ADMIN` được ghim/bỏ ghim)*.

2. **Popup Tạo / Chỉnh Sửa Bài Đăng (`160fc540...` — dùng `Dialog` của Radix UI)**:
   - Mở ra khi bấm nút **`+ Đăng bài`** trên Header (hoặc khi chọn **`Sửa bài đăng`** từ menu `•••`):
     - Header modal: icon + `"Tạo bài đăng mới"` (hoặc `"Chỉnh sửa bài đăng"`) + `"Đăng vào #<channel> · <PROJECT_KEY>"` + nút đóng `×`.
     - Hàng tác giả: `Avatar` + tên + role badge (`OWNER` / `MEMBER`) + `Select` chọn phân loại bài (`Thông báo dự án` = `ANNOUNCEMENT` | `Bài đăng thường` = `GENERAL`).
     - Input **`Tiêu đề bài đăng`** (`title`, tùy chọn, tối đa `200` Unicode code points).
     - Khung **`Nội dung`** (`content`, bắt buộc, `1..5.000` Unicode code points): hộp bo tròn viền đơn chứa `<textarea>` không viền trong + hàng dưới gồm 4 icon công cụ và bộ đếm `0 / 5000`.
     - Footer modal: ghi chú phạm vi hiển thị + nút `Hủy bỏ` + nút chính **`Đăng bài`** (khi sửa là **`Lưu thay đổi`**).

3. **Thẻ Bài Đăng trong Feed (`Post Card` — cột căn giữa `max-w-[760px] mx-auto py-4 px-5 space-y-4`)**:
   - **Không có khung nhập chat cố định ở đáy màn hình Channel!**
   - Nếu `postCategory === "ANNOUNCEMENT"`: hiển thị dải nhấn đầu thẻ `bg-brand-soft text-brand-strong px-5 py-2 text-[11px] font-bold uppercase` (`THÔNG BÁO DỰ ÁN`).
   - **Header bài đăng**:
     - Trái: `Avatar` (`size-10`) + tên tác giả + badge `OWNER` / `MEMBER` + dòng thời gian (`Hôm nay lúc HH:mm` + `· Đã chỉnh sửa` nếu `editedAt != null`).
     - Phải: **Nút menu 3 chấm ngang (`•••` — `MoreHorizontal` mở `DropdownMenu`)**:
       - Mục **`Sửa bài đăng`**: chỉ hiển thị khi `senderAccountId === currentAccount.id` và bài chưa thu hồi.
       - Mục **`Thu hồi bài đăng`** (`text-danger`): hiển thị cho chính tác giả hoặc Project `OWNER` (`BR-CHAT-08`).
   - **Thân bài đăng**:
     - Tiêu đề đậm `text-base font-bold text-primary` *(nếu `title` khác null/rỗng)*.
     - Nội dung bài đăng `text-sm text-primary leading-relaxed whitespace-pre-wrap break-words` *(render plain text an toàn chống XSS, tuyệt đối không dùng `dangerouslySetInnerHTML`)*.
     - Nếu bài đã bị thu hồi (`revoked === true`): ẩn tiêu đề/tương tác, hiển thị hộp nét đứt *"Bài đăng này đã được thu hồi"*.
   - **Khối tương tác UI (`Thích · Bình luận · Chia sẻ`)**:
     - **`Thích` (6 reactions — hoạt động thật)**: nút bấm mặc định thả `LIKE`, hover mở khay chọn 6 biểu cảm (`👍 ❤️ 😂 😮 😢 😡`), bấm lại reaction đang chọn để gỡ (`PUT`/`DELETE .../reactions/me`).
     - **`Chia sẻ` (hoạt động thật)**: mở `SharePostDialog` chọn nhiều phòng nhận, tự động lọc đúng phạm vi (`Project Channel` chỉ share tới Channel/Nhóm cùng Project; `Global Channel` share tới cả Global Channel/Nhóm/DM lẫn Channel/Nhóm các dự án tham gia). Bài được chia sẻ hiển thị dạng mini-post card (`SharedPostCard`) kèm link `Xem bài gốc ↗` nhảy tới đúng bài viết và highlight trong 2.6 giây.
     - **`Bình luận`**: mới dừng ở khung preview UI (v2 placeholder).

4. **Trạng thái Channel Đã Lưu Trữ (`1be62645...` — Read-Only)**:
   - Sidebar trái active vào mục **`Lưu trữ (<N>)`**.
   - Header gắn badge vàng `ĐÃ LƯU TRỮ (ARCHIVED)` (`bg-warning-soft text-warning`), ẩn nút `+ Đăng bài`.
   - Đầu feed hiển thị thẻ cảnh báo vàng **`Channel đã được lưu trữ — Chế độ chỉ đọc`** kèm badge `Chỉ OWNER` và nút **`Khôi phục Channel`** (chỉ hiện/kích hoạt khi caller là Project `OWNER`).
   - Mọi thẻ bài đăng cũ ẩn nút `•••` (`Sửa`/`Thu hồi`) và ghi chú `· Chỉ đọc`.

---

## 5. Ranh Giới Tính Năng Trên Giao Diện: `Phiên 1 (v1)` vs `Phiên 2 (v2)`

> Đặc tả API & hợp đồng backend đầy đủ cho Phiên 2 xem tại `be_go/docs/chat/chat-phase2-spec.md` (`D17–D24`).

| Thành phần UI trên Stitch | Trạng thái v1 & Phiên 2 |
|---|---|
| Cây Sidebar (`CHANNEL`, `GROUP CHAT`, `Lưu trữ`, `Tin nhắn`), Badge số tin chưa đọc DM/Group (`unreadCount`), đánh dấu đã đọc (`PUT /read-state`), Tìm kiếm & Shared Links trong DM/Group, Ẩn tin nhắn 1 phía | **Đã xong ở v1** (REST + STOMP WebSocket `/ws/chat`) |
| Mở/tạo DM 1–1, tạo Group, tạo Project/Global Channel, Archive/Khôi phục Channel, Thêm/xóa member, công tắc `requireApproval` + duyệt `CHỜ DUYỆT` cho cả Group & Channel, Modal `Chuyển quyền Admin & Rời nhóm` | **Đã xong ở v1** |
| Gửi/Sửa/Thu hồi tin nhắn (DM/Group) & bài đăng Channel (`title`, `postCategory`), Retry `clientMessageId`, `beforeSeq`/`afterSeq`, 6 reaction (DM/Group/Channel), Share bài viết đa phòng, Comment bài đăng Channel | **Đã xong ở v1** |
| Icon `Emoji` (`ChatEmojiPicker`) trong hộp nhập tin / Popup đăng bài | **Đã xong ở v1** (chèn Emoji Unicode tại con trỏ `<textarea>`) |
| **Đính kèm Ảnh/File qua AWS S3 (`Paperclip`)** (DM, Group, Channel Post), **Ghim (`Pin` max 5 — DM/Group: mọi `ACTIVE` member; Channel: `OWNER`/`ADMIN`)**, **Mention `@` (`AtSign`, hỗ trợ `@all` ở Group/Channel)**, **Code block (`Code2` — Markdown an toàn qua `chat-code-text.tsx`, không HTML)**, **Mute phòng**, **Tìm kiếm bài & Badge chưa đọc Channel**, **In-App Notification (chuông/SSE)** | **Triển khai ở Phiên 2 — Chặng 2A** — nối API thật từ Pha 2.0/2.1 *(role `VIEWER` & `Rich Text HTML` đẩy sang Chặng 2B)* |

### 5.1. Luồng Dùng Chung Nén Ảnh & Upload AWS S3 Phía Client (Phiên 2)
Tạo 1 helper dùng chung ở `src/features/chat/chat-media-upload.ts` cho cả DM, Group và Channel Post:
1. **Nén ảnh trước khi upload (`Canvas API`)**: với `image/jpeg`, `image/png`, `image/webp` có dung lượng `>= 200KB`, scale giữ tỷ lệ với cạnh dài tối đa `1920px` và nén sang `image/webp` (`quality = 0.82`). Giữ nguyên `image/gif` động, ảnh `< 200KB` và file tài liệu (`pdf/docx/xlsx/pptx/txt/csv/zip`).
2. **Xin Presigned PUT URL**: gọi `POST /api/v1/chat/rooms/{roomId}/attachments/presign` nhận `{ attachmentId, uploadUrl }`.
3. **Upload thẳng lên S3**: `fetch(uploadUrl, { method: "PUT", headers: { "Content-Type": file.type }, body: file })`.
4. **Đính kèm vào tin nhắn / bài đăng**: truyền mảng `attachmentIds` khi gửi `POST /messages` hoặc `POST .../posts` (cho phép không có text nếu có file). Khi hiển thị hoặc tải file, gọi `GET .../attachments/{attachmentId}/url` để lấy Presigned GET URL (`900s`).

---

## 6. Tổ Chức Thư Mục FE, Đa Ngôn Ngữ (`i18n`) & Trạng Thái Bắt Buộc (`DoD`)

### 6.1. Cấu trúc thư mục chuẩn trong `fe_go/src/features/chat/`
```text
fe_go/src/features/chat/
├── api/
│   ├── chat-api.ts                  # Fetch wrappers cho DM, Group, Channel, Messages, ReadState
│   └── chat-ws-client.ts            # STOMP over SockJS client (/ws/chat), subscribe, reconnect & ACCESS_REVOKED
├── state/
│   ├── chat-store.ts                # Quản lý danh sách phòng, unreadCount, dedupe theo messageId/clientMessageId
│   └── message-sync.ts              # Thuật toán beforeSeq, afterSeq backfill nhiều trang & retry queue
├── components/
│   ├── sidebar/                     # ProjectChatTree (Channel + Group), DirectMessageSidebarSection
│   ├── common/                      # ChatRoomHeader, RightInfoDrawerShell, RevokedMessageBox
│   ├── conversation/                # TwoSidedMessageList, MessageBubble, SyncedComposerCard (dùng chung DM & Group)
│   ├── group/                       # GroupInfoDrawer, JoinRequestApprovalList, TransferAdminDialog
│   └── channel/                     # ChannelPostFeed, ChannelPostCard, CreateOrEditPostDialog, ArchivedChannelBanner
├── types.ts                         # TypeScript interfaces khớp 100% DTO Java Record của Backend
└── chat-sync.test.mjs               # Unit test cho dedupe, seq ordering, unread badge & retry idempotency
```

### 6.2. Quy tắc Đa ngôn ngữ (`vi` / `en`) & Accessibility
1. **Đa ngôn ngữ (`vi` / `en`)**: Toàn bộ nhãn công khai nên quy về [`src/lib/i18n/messages.ts`](../../src/lib/i18n/messages.ts) (`vi`/`en`). *Lưu ý hiện trạng v1*: các màn hình Chat/Channel/Hub mới (`src/features/channels/`, `src/features/chat/`) hiện đang dùng trực tiếp tiếng Việt để khớp tiến độ tích hợp; việc tách toàn bộ chuỗi Chat/Channel sang `useI18n()` được theo dõi ở task tiếp theo.
2. **Đầy đủ 4 trạng thái UI theo `definition-of-done.md` Mục 3**:
   - `Loading`: dùng `Skeleton` cho danh sách phòng ở Sidebar, luồng tin nhắn/bài đăng và Drawer thành viên.
   - `Empty`: dùng `EmptyState` khi phòng mới lập chưa có tin nhắn/bài đăng nào.
   - `Error`: banner báo lỗi rõ ràng kèm nút `Thử lại` khi tải lịch sử thất bại hoặc mất kết nối WebSocket (`Đang kết nối lại...`).
   - `Read-only / Revoked Access`: khóa/ẩn khung nhập khi phòng hoặc Project bị archive (`409`); khi nhận WebSocket event `ACCESS_REVOKED` (bị xóa khỏi Group/Channel/Project) thì hiện toast thông báo và điều hướng user ra khỏi phòng ngay lập tức (`D12`).
3. **Tương thích Vinext / Cloudflare Workers**: Không import module chỉ chạy trên Node.js (`fs`, `net`, `tls`) vào các file client trong `src/features/chat/`. Luôn chạy kiểm tra đủ `npm run lint && npm run build && npm run build:vinext` trước khi tạo Pull Request.

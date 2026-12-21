/* =========================================================
   CẤU HÌNH FIREBASE
   1. Vào https://console.firebase.google.com → tạo project.
   2. Project settings → Your apps → thêm Web app (</>) → copy firebaseConfig dán vào dưới.
   3. Build → Authentication → Get started → Sign-in method → bật "Email/Password".
   4. Authentication → Settings → Authorized domains → Add domain: glassesmoe.github.io
   ========================================================= */
export const firebaseConfig = {
  apiKey: "DAN_API_KEY_VAO_DAY",
  authDomain: "your-project.firebaseapp.com",
  projectId: "your-project",
  storageBucket: "your-project.appspot.com",
  messagingSenderId: "000000000000",
  appId: "1:000000000000:web:0000000000000000"
};

/* Email nào nằm trong danh sách này sẽ vào trang Quản trị (admin.html).
   Mọi tài khoản khác mặc định là Thành viên. Ví dụ: ["admin@gmail.com"] */
export const ADMIN_EMAILS = [];

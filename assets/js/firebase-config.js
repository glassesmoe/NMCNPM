/* =========================================================
   CẤU HÌNH FIREBASE
   1. Vào https://console.firebase.google.com → tạo project.
   2. Project settings → Your apps → thêm Web app (</>) → copy firebaseConfig dán vào dưới.
   3. Build → Authentication → Get started → Sign-in method → bật "Email/Password".
   4. Authentication → Settings → Authorized domains → Add domain: glassesmoe.github.io
   ========================================================= */
export const firebaseConfig = {
  apiKey: "AIzaSyDaXrHGnwNBmpuCMvbMzSA92NroM_j1aWs",
  authDomain: "nmcnpm-taskmanager.firebaseapp.com",
  projectId: "nmcnpm-taskmanager",
  storageBucket: "nmcnpm-taskmanager.firebasestorage.app",
  messagingSenderId: "267871036131",
  appId: "1:267871036131:web:10fab8d0c6a06dfb239bd6"
};

/* Email nào nằm trong danh sách này sẽ vào trang Quản trị (admin.html).
   Mọi tài khoản khác mặc định là Thành viên. Ví dụ: ["admin@gmail.com"] */
export const ADMIN_EMAILS = ["dangkhoaisme2006@gmail.com", "quantri@taskmanager.test"];

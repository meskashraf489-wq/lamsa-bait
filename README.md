# مسك | متجر إلكتروني

متجر عربي متصل بـ Firebase Authentication وCloud Firestore، مع لوحة إدارة للمنتجات والطلبات والمخزون والمصروفات.

## تشغيل مجاني

- الواجهة تطبيق ثابت يمكن استضافته على GitHub Pages مجانًا.
- قاعدة البيانات وتسجيل دخول المدير على Firebase Spark. لا توجد Cloud Functions أو Cloud Storage.
- صور المنتجات تُضغط إلى JPEG وتُحفظ داخل مستند المنتج؛ احرص أن تظل الصور صغيرة لتبقى المستندات ضمن حد Firestore.
- حدود Firebase المجانية تنطبق، ولا يتم تفعيل الفوترة تلقائيًا.

## إعداد Firebase لأول مرة

1. من Firebase Console في Chrome افتح المشروع `misk-bea95` وأنشئ تطبيق Web باسم `Misk Store`.
2. فعّل Firestore Database وابدأ بوضع الإنتاج، ثم انشر القواعد الموجودة في `firestore.rules` من صفحة Rules.
3. فعّل Email/Password من Authentication، وأنشئ مستخدم المدير.
4. انسخ UID للمستخدم وأنشئ مستندًا في مجموعة `admin_users` باسم UID نفسه. اترك محتواه فارغًا. أنشئ المستند من Console فقط.
5. أضف إعدادات تطبيق الويب إلى بيئة البناء: `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_APP_ID`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`.
6. عند إعداد GitHub Pages، أضف نطاق الموقع إلى Authorized domains في Firebase Authentication.

لا تضع كلمة مرور المدير أو مفاتيح حسابات الخدمة في GitHub. Firebase Web API key معرف عميل عام؛ حماية البيانات تأتي من قواعد Firestore.

## محليًا

```sh
npm ci
Copy-Item .env.example .env
npm run dev
```

املأ إعدادات تطبيق Firebase في `.env` لتجربة الاتصال بقاعدة البيانات.

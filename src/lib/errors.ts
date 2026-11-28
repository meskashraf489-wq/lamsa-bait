import { ApiError } from "./api-error";

const messages: Record<string, string> = {
  network: "مفيش اتصال بالسيرفر. اتأكد من النت وجرب تاني.",
  firebase_config_missing: "إعداد Firebase ناقص. أضف بيانات تطبيق الويب في ملف البيئة.",
  admin_not_configured: "حساب المدير لم يُفعّل بعد. أضف UID الحساب إلى مجموعة admin_users في Firestore.",
  admin_setup_console: "أنشئ حساب المدير من Firebase Console ثم أضف UID إلى admin_users.",
  "auth/invalid-credential": "البريد الإلكتروني أو كلمة المرور غير صحيحين.",
  "auth/invalid-email": "صيغة البريد الإلكتروني غير صحيحة.",
  "auth/email-already-in-use": "البريد الإلكتروني مسجل بالفعل. سجّل الدخول بدلًا من ذلك.",
  "auth/weak-password": "كلمة المرور لازم تكون 8 أحرف أو أرقام على الأقل.",
  "auth/operation-not-allowed": "تسجيل البريد وكلمة المرور غير مفعّل في Firebase Authentication.",
  customer_profile_missing: "ملف العميل غير مكتمل. تواصل مع الدعم لمراجعة الحساب.",
  "auth/too-many-requests": "محاولات كثيرة. انتظر قليلًا ثم أعد المحاولة.",
  "permission-denied": "لا توجد صلاحية أو لم تكتمل إعدادات Firestore.",
  unauthorized: "الجلسة انتهت. سجّل الدخول تاني.",
  invalid_credentials: "اسم المستخدم أو كلمة المرور غلط.",
  already_initialized: "الحساب متسجل بالفعل. سجّل الدخول.",
  store_closed: "المتجر مقفول حاليًا ومش بيستقبل طلبات. جرب بعدين.",
  invalid_input: "في بيانات ناقصة أو غير صحيحة. راجع الحقول وجرب تاني.",
  invalid_phone: "رقم الموبايل غير صحيح. اكتب رقم مصري زي 01012345678.",
  invalid_upload: "الصورة غير صالحة أو حجمها كبير. جرب صورة تانية.",
  upload_pending: "الصورة لسه متسجلتش. جرب ترفعها تاني.",
  upload_failed: "فشل رفع الصورة. جرب تاني.",
  payload_too_large: "البيانات أكبر من المسموح.",
  database_unavailable: "السيرفر مش متاح حاليًا. جرب بعد شوية.",
  not_found: "الحاجة دي مش موجودة.",
  write_conflict: "حصل تعارض في الحفظ. حدّث الصفحة وجرب تاني.",
  product_unavailable: "في منتج في السلة مش متاح حاليًا. حدّث السلة.",
  stock_unavailable: "الكمية المطلوبة لم تعد متاحة. راجع سلتك وجرب تاني.",
  invalid_status: "حالة الطلب غير صحيحة.",
  invalid_size: "حجم الصورة غير مقبول.",
  too_many_items: "عدد المنتجات في الطلب كبير جدًا.",
  server_error: "حصل خطأ غير متوقع. جرب تاني.",
};

export function errorText(error: unknown): string {
  if (error instanceof ApiError) {
    return messages[error.code] ?? messages.server_error;
  }
  if (error && typeof error === "object" && "code" in error) {
    const code = String(error.code);
    return messages[code] ?? messages.server_error;
  }
  if (error instanceof TypeError) return messages.network;
  return messages.server_error;
}

export function isUnauthorized(error: unknown): boolean {
  return error instanceof ApiError && error.status === 401;
}

export type Product = {
  id: string;
  name: string;
  description: string;
  category: string;
  price: number;
  costPrice: number;
  stockQuantity: number | null;
  imagePath: string;
  isActive: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
};

export type StoreSettings = {
  name: string;
  tagline: string;
  deliveryFee: number;
  whatsapp: string;
  isOpen: boolean;
};

export type StoreData = {
  settings: StoreSettings;
  products: Product[];
};

export type CartLine = {
  product: Product;
  qty: number;
};

export type OrderItem = {
  id: string;
  name: string;
  price: number;
  qty: number;
  imagePath: string;
  unitCost?: number;
  stockTracked?: boolean;
};

export type OrderStatus = "new" | "confirmed" | "shipped" | "delivered" | "cancelled";

export type AdminOrder = {
  id: string;
  orderNumber: number;
  customerName: string;
  phone: string;
  address: string;
  notes: string;
  items: OrderItem[];
  subtotal: number;
  deliveryFee: number;
  total: number;
  status: OrderStatus;
  createdAt: string;
};

export type Expense = {
  id: string;
  description: string;
  amount: number;
  createdAt: string;
};

export type CreatedOrder = {
  orderNumber: number;
  subtotal: number;
  deliveryFee: number;
  total: number;
};

export type CheckoutInput = {
  customerName: string;
  phone: string;
  address: string;
  notes: string;
  items: { id: string; qty: number }[];
};

export type CustomerProfile = {
  uid: string;
  name: string;
  email: string;
  phone: string;
  address: string;
  createdAt: string;
  updatedAt: string;
};

export type ProductInput = {
  name: string;
  description: string;
  category: string;
  price: number;
  costPrice: number;
  stockQuantity: number | null;
  imagePath: string;
  isActive: boolean;
};

export const ORDER_STATUSES: { value: OrderStatus; label: string }[] = [
  { value: "new", label: "جديد" },
  { value: "confirmed", label: "تم التأكيد" },
  { value: "shipped", label: "تم الشحن" },
  { value: "delivered", label: "تم التسليم" },
  { value: "cancelled", label: "ملغي" },
];

export const statusLabel = (status: OrderStatus) =>
  ORDER_STATUSES.find((item) => item.value === status)?.label ?? status;

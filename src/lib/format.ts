const moneyFormatter = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

export function money(value: number): string {
  return `${moneyFormatter.format(Math.round(value))} ج.م`;
}

const dateFormatter = new Intl.DateTimeFormat("ar-EG-u-nu-latn", {
  day: "numeric",
  month: "long",
  hour: "2-digit",
  minute: "2-digit",
});

export function dateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return dateFormatter.format(date);
}

export function orderNo(value: number): string {
  return `#${value}`;
}

export function waLink(phone: string, text?: string): string {
  let digits = phone.replace(/[^\d]/g, "");
  if (digits.startsWith("0020")) digits = digits.slice(4);
  else if (digits.startsWith("20") && digits.length === 12) digits = digits.slice(2);
  if (digits.startsWith("0")) digits = digits.slice(1);
  const url = `https://wa.me/20${digits}`;
  return text ? `${url}?text=${encodeURIComponent(text)}` : url;
}

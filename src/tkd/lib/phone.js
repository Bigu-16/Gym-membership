/** Real numbers are saved as +251…; anything else (e.g. TBA-012 from the paper sheet) is a placeholder. */
export const hasRealPhone = (phone) => Boolean(phone) && phone.startsWith('+');

/** +251911223344 → 0911 223 344, the way people read numbers out here. */
export function displayPhone(phone) {
  if (!hasRealPhone(phone)) return '';
  const local = phone.startsWith('+251') ? `0${phone.slice(4)}` : phone;
  return local.length === 10 ? `${local.slice(0, 4)} ${local.slice(4, 7)} ${local.slice(7)}` : local;
}

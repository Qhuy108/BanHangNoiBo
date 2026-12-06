/** Tính tổng tiền mặc định theo bậc thang: 1 món = 15.000đ, >= 2 món = 10.000đ/món. */
export function calculateOrderTotal(quantity: number): number {
  if (!Number.isInteger(quantity) || quantity < 1) {
    throw new Error('Số lượng sản phẩm phải là số nguyên >= 1');
  }
  return quantity === 1 ? 15_000 : quantity * 10_000;
}

/** Định dạng tiền VNĐ với dấu chấm ngăn cách hàng nghìn và hậu tố 'đ'. */
export function formatVnd(amount: number): string {
  const safe = Math.round(amount);
  const sign = safe < 0 ? '-' : '';
  const digits = Math.abs(safe).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${sign}${digits}đ`;
}

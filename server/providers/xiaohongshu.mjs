/**
 * 小红书没有公开的教程检索接口。
 * 这里不做抓取、不拼造链接，只返回明确的不可用状态。
 */
export const XIAOHONGSHU_STATUS = {
  status: 'unsupported',
  reason: '小红书未提供公开的教程检索接口，无法自动检索。可在课程下方查看已保存的小红书原帖。',
  items: [],
  total: 0
};

export async function searchXiaohongshu() {
  return { ...XIAOHONGSHU_STATUS, items: [] };
}

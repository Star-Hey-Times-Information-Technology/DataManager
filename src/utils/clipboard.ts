import { writeText } from '@tauri-apps/plugin-clipboard-manager';

/**
 * 现代剪贴板复制工具，优先使用 Tauri 原生插件，并提供多个回退方案。
 * 彻底解决了在 Tauri 应用中执行异步操作后失去用户上下文导致的复制权限问题。
 */
export async function copyToClipboard(text: string): Promise<void> {
    // 1. 优先使用 Tauri 原生剪贴板插件 (最可靠，无安全上下文或用户点击限制)
    try {
        await writeText(text);
        return;
    } catch (err) {
        console.warn('Tauri Native Clipboard 失败，尝试 Web 方案:', err);
    }

    // 2. 尝试使用现代 Web Clipboard API
    try {
        if (navigator.clipboard && window.isSecureContext) {
            await navigator.clipboard.writeText(text);
            return;
        }
    } catch (err) {
        console.warn('现代 Web 剪贴板 API 失败，尝试旧版回退:', err);
    }

    // 3. 最终回退方案：使用隐藏的 textarea
    const textArea = document.createElement('textarea');
    textArea.value = text;
    textArea.style.position = 'fixed';
    textArea.style.left = '-9999px';
    textArea.style.top = '-9999px';
    textArea.style.opacity = '0';
    document.body.appendChild(textArea);

    textArea.focus();
    textArea.select();

    try {
        const successful = document.execCommand('copy');
        if (!successful) throw new Error('execCommand copy 返回 false');
    } catch (err) {
        console.error('所有剪贴板方案均失败:', err);
        throw new Error('权限受限：无法访问剪贴板，请检查应用配置');
    } finally {
        document.body.removeChild(textArea);
    }
}

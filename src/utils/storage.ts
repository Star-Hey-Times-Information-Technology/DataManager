/**
 * Tauri Store 本地存储工具
 * 将数据保存到用户应用数据目录下的 JSON 文件中
 */
import { Store } from '@tauri-apps/plugin-store'

const STORE_NAME = 'connections.json'
let store: Store | null = null

/**
 * 获取存储实例（单例模式）
 */
async function getStore(): Promise<Store> {
    if (!store) {
        store = await Store.load(STORE_NAME)
    }
    return store
}

/**
 * 保存数据到本地存储
 * @param key 存储键名
 * @param value 要保存的值
 */
export async function saveToStore<T>(key: string, value: T): Promise<void> {
    try {
        const s = await getStore()
        await s.set(key, value)
        await s.save()
    } catch (error) {
        console.error('保存数据失败:', error)
        throw error
    }
}

/**
 * 从本地存储读取数据
 * @param key 存储键名
 * @returns 存储的值，如果不存在则返回 null
 */
export async function loadFromStore<T>(key: string): Promise<T | null> {
    try {
        const s = await getStore()
        const value = await s.get<T>(key)
        return value ?? null
    } catch (error) {
        console.error('读取数据失败:', error)
        return null
    }
}

/**
 * 删除本地存储中的数据
 * @param key 存储键名
 */
export async function removeFromStore(key: string): Promise<void> {
    try {
        const s = await getStore()
        await s.delete(key)
        await s.save()
    } catch (error) {
        console.error('删除数据失败:', error)
        throw error
    }
}

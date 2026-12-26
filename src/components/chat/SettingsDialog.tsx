import { useRef, useState } from 'react';
import type { LlmConfig } from '../../types';
import { probeConnection, type ConnectionReport } from '../../services/llm';

/**
 * AI 连接设置
 * ------------------------------------------------------------
 * 只做一件事：填「OpenAI 兼容」的三个参数。
 * 常见的可用地址：
 *   DeepSeek   https://api.deepseek.com/v1       模型 deepseek-chat
 *   月之暗面   https://api.moonshot.cn/v1        模型 moonshot-v1-8k
 *   本地 Ollama http://localhost:11434/v1        模型 qwen2.5:7b（apiKey 随便填）
 */
interface SettingsDialogProps {
  config: LlmConfig;
  useMock: boolean;
  /** M8：是否允许为「抓结构」多花一次调用 */
  weakRead: boolean;
  onSave: (config: LlmConfig, useMock: boolean, weakRead: boolean) => void;
  onClose: () => void;
}

export default function SettingsDialog({
  config,
  useMock,
  weakRead,
  onSave,
  onClose,
}: SettingsDialogProps) {
  const [form, setForm] = useState<LlmConfig>(config);
  const [mock, setMock] = useState(useMock);
  const [weak, setWeak] = useState(weakRead);

  // 连接自检：测的是"表单里当前填的内容"，不要求先保存 —— 边填边试最省事
  const [probing, setProbing] = useState(false);
  const [report, setReport] = useState<ConnectionReport | null>(null);

  /**
   * 自检也要能喊停
   * ------------------------------------------------------------
   * `probeConnection` 自带超时（首字 20 秒 / 整次 45 秒），最坏 45 秒一定出结论；
   * 但用户改完地址想立刻重试时不必干等 —— 而且关掉弹窗时必须把请求掐掉，
   * 否则一个悬着的请求会在组件卸载后回来 setState。
   */
  const probeRef = useRef<AbortController | null>(null);

  const stopProbe = () => {
    probeRef.current?.abort();
    probeRef.current = null;
  };

  const testConnection = async () => {
    setProbing(true);
    setReport(null);
    const controller = new AbortController();
    probeRef.current = controller;
    try {
      setReport(await probeConnection(form, controller.signal));
    } finally {
      setProbing(false);
      probeRef.current = null;
    }
  };

  // 关窗一律先掐掉在跑的自检：取消、保存、右上角 × 都是同一条路径
  const close = () => {
    stopProbe();
    onClose();
  };

  // 本地服务（Ollama 之类）不需要 Key，其余必须有 Key 才能测
  const isLocal = /localhost|127\.0\.0\.1/.test(form.baseURL);
  const canTest = form.baseURL.trim().length > 0 && (isLocal || form.apiKey.trim().length > 0);

  // 改了参数就作废上一次的结果，避免"改完 Key 还显示旧的已连通"
  const patch = (next: Partial<LlmConfig>) => {
    setForm({ ...form, ...next });
    setReport(null);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-md rounded-lg border border-line bg-surface p-4 shadow-xl">
        <h2 className="mb-3 text-sm font-semibold">AI 连接设置</h2>

        <label className="mb-2 block text-xs text-muted">
          Base URL（OpenAI 兼容地址）
          <input
            value={form.baseURL}
            onChange={(e) => patch({ baseURL: e.target.value })}
            className="mt-1 w-full rounded border border-line bg-bg px-2 py-1.5 text-sm outline-none focus:border-accent"
            placeholder="https://api.deepseek.com/v1"
          />
        </label>

        <label className="mb-2 block text-xs text-muted">
          API Key（只保存在你本机浏览器，不会上传）
          <input
            type="password"
            value={form.apiKey}
            onChange={(e) => patch({ apiKey: e.target.value })}
            className="mt-1 w-full rounded border border-line bg-bg px-2 py-1.5 text-sm outline-none focus:border-accent"
            placeholder="sk-..."
          />
        </label>

        <div className="mb-3 flex gap-2">
          <label className="flex-1 text-xs text-muted">
            模型
            <input
              value={form.model}
              onChange={(e) => patch({ model: e.target.value })}
              className="mt-1 w-full rounded border border-line bg-bg px-2 py-1.5 text-sm outline-none focus:border-accent"
            />
          </label>
          <label className="w-24 text-xs text-muted">
            温度
            <input
              type="number"
              step="0.1"
              min="0"
              max="1"
              value={form.temperature}
              onChange={(e) => patch({ temperature: Number(e.target.value) })}
              className="mt-1 w-full rounded border border-line bg-bg px-2 py-1.5 text-sm outline-none focus:border-accent"
            />
          </label>
        </div>

        <label className="mb-4 flex items-center gap-2 text-xs text-fg">
          <input
            type="checkbox"
            checked={mock}
            onChange={(e) => setMock(e.target.checked)}
          />
          演示模式（不联网，用假回答走通全部流程）
        </label>

        <label className="mb-4 flex items-start gap-2 text-xs text-fg">
          <input
            type="checkbox"
            checked={form.jsonMode ?? false}
            onChange={(e) => patch({ jsonMode: e.target.checked })}
            className="mt-0.5"
          />
          <span>
            JSON 严格模式（请求带 <code>response_format</code>）
            <span className="block text-[11px] leading-4 text-muted">
              能让弱模型更稳定地吐出 JSON；但部分「OpenAI 兼容」服务不支持，
              打开后若提问直接报 400，关掉即可。
            </span>
          </span>
        </label>

        <label className="mb-4 flex items-start gap-2 text-xs text-fg">
          <input
            type="checkbox"
            checked={weak}
            onChange={(e) => setWeak(e.target.checked)}
            className="mt-0.5"
          />
          <span>
            弱通读抓结构（多花 1 次调用）
            <span className="block text-[11px] leading-4 text-muted">
              章节编号 / 目录抓不出结构时，让模型看一遍样本重建目录，
              大纲才有真实层级。关掉 = 只用规则骨架（0 次调用，大纲会平一些）。
              <strong className="text-fg">有目录或编号清楚的书本来就一次都不会触发。</strong>
            </span>
          </span>
        </label>

        <div className="mb-4 rounded border border-line bg-surface-2 p-2">
          <div className="flex items-center gap-2">
            <button
              onClick={() => (probing ? stopProbe() : void testConnection())}
              disabled={!probing && !canTest}
              className="rounded border border-line bg-bg px-2.5 py-1 text-xs text-fg hover:bg-surface disabled:opacity-40"
              title={probing ? '立刻停止这次自检' : '用当前填写的参数发一条最短的请求'}
            >
              {probing ? '停止测试' : '测试连接'}
            </button>
            <span className="text-[11px] leading-5 text-muted">
              测三件事：能否连通、首字延迟、模型是否守 JSON 协议
            </span>
          </div>

          {report && (
            <p
              className={`mt-2 text-xs leading-5 ${
                !report.ok ? 'text-red-500' : report.jsonOk ? 'text-fg' : 'text-yellow-500'
              }`}
            >
              {report.message}
            </p>
          )}
          {!form.apiKey.trim() && !isLocal && (
            <p className="mt-2 text-[11px] text-muted">还没填 API Key，无法测试</p>
          )}
        </div>

        <div className="flex justify-end gap-2">
          <button
            onClick={close}
            className="rounded px-3 py-1.5 text-sm text-muted hover:bg-surface-2"
          >
            取消
          </button>
          <button
            onClick={() => {
              onSave(form, mock, weak);
              close();
            }}
            className="rounded bg-accent px-3 py-1.5 text-sm text-accent-fg"
          >
            保存
          </button>
        </div>
      </div>
    </div>
  );
}

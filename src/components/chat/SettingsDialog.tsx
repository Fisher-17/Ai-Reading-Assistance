import { useState } from 'react';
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
  onSave: (config: LlmConfig, useMock: boolean) => void;
  onClose: () => void;
}

export default function SettingsDialog({
  config,
  useMock,
  onSave,
  onClose,
}: SettingsDialogProps) {
  const [form, setForm] = useState<LlmConfig>(config);
  const [mock, setMock] = useState(useMock);

  // 连接自检：测的是"表单里当前填的内容"，不要求先保存 —— 边填边试最省事
  const [probing, setProbing] = useState(false);
  const [report, setReport] = useState<ConnectionReport | null>(null);

  const testConnection = async () => {
    setProbing(true);
    setReport(null);
    try {
      setReport(await probeConnection(form));
    } finally {
      setProbing(false);
    }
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

        <div className="mb-4 rounded border border-line bg-surface-2 p-2">
          <div className="flex items-center gap-2">
            <button
              onClick={() => void testConnection()}
              disabled={probing || !canTest}
              className="rounded border border-line bg-bg px-2.5 py-1 text-xs text-fg hover:bg-surface disabled:opacity-40"
              title="用当前填写的参数发一条最短的请求"
            >
              {probing ? '测试中…' : '测试连接'}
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
            onClick={onClose}
            className="rounded px-3 py-1.5 text-sm text-muted hover:bg-surface-2"
          >
            取消
          </button>
          <button
            onClick={() => {
              onSave(form, mock);
              onClose();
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

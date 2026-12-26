import { useEffect } from 'react';
import TopBar from './components/layout/TopBar';
import SplitPane from './components/layout/SplitPane';
import ChatPanel from './components/chat/ChatPanel';
import RecordPicker from './components/records/RecordPicker';
import ReaderPane from './components/reader/ReaderPane';
import { useUiStore } from './store/useUiStore';
import { bootstrap } from './store/hydrate';

/**
 * 应用根组件：顶栏 + 左右两栏
 * 布局用 flex 纵向撑满视口高度，中间分栏 flex-1 + min-h-0 才能让内部滚动生效
 * （min-h-0 是 flex 布局里最容易踩的坑：不加的话子元素的 overflow 不生效）
 */
export default function App() {
  const recordPicker = useUiStore((s) => s.recordPicker);
  const closeRecordPicker = useUiStore((s) => s.closeRecordPicker);

  // 启动时把 records/ 里的原文 / 批注 / 对话装回界面
  useEffect(() => {
    void bootstrap();
  }, []);

  return (
    <div className="flex h-full flex-col">
      <TopBar />
      <SplitPane left={<ChatPanel />} right={<ReaderPane />} />
      {recordPicker && (
        <RecordPicker
          // key 让切换"文本/对话"时重新挂载：列表与勾选都要跟着重置
          key={recordPicker}
          kind={recordPicker}
          onClose={closeRecordPicker}
        />
      )}
    </div>
  );
}

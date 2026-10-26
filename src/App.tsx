import TopBar from './components/layout/TopBar';
import SplitPane from './components/layout/SplitPane';
import ChatPanel from './components/chat/ChatPanel';
import ReaderPane from './components/reader/ReaderPane';

/**
 * 应用根组件：顶栏 + 左右两栏
 * 布局用 flex 纵向撑满视口高度，中间分栏 flex-1 + min-h-0 才能让内部滚动生效
 * （min-h-0 是 flex 布局里最容易踩的坑：不加的话子元素的 overflow 不生效）
 */
export default function App() {
  return (
    <div className="flex h-full flex-col">
      <TopBar />
      <SplitPane left={<ChatPanel />} right={<ReaderPane />} />
    </div>
  );
}

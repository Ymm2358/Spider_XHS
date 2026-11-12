import Empty from "../components/Empty";
import Page from "../components/Page";

export default function Publish() {
  return (
    <Page
      title="发布"
      description="发布入口暂时关着：创作者二维码会授权到千帆，Cookie 导入缺 CAS/DS，设备指纹也对不上。现在发布走手工。"
      actions={
        <button
          type="button"
          className="rounded-lg bg-accent px-3 py-1.5 text-[12px] font-medium text-white opacity-50"
          disabled
        >
          新建发布
        </button>
      }
    >
      <div className="rounded-xl border border-line bg-panel px-4 py-3 text-[11px] leading-5 text-muted">
        草稿可以在「写稿」页整理好，发布时复制过去。等有可折腾的小号，再改成手机号验证码登录把这条链接上。
      </div>

      <div className="overflow-hidden rounded-xl border border-line bg-panel">
        <div className="px-4 py-10">
          <Empty
            title="发布队列未启用"
            description="/api/publish/jobs 已经在后端，等创作者账号登录跑通，这里再打开。"
          />
        </div>
      </div>
    </Page>
  );
}

import { Link } from "react-router-dom";
import { Reveal } from "@/components/Reveal";
import supportWechat from "@/assets/images/support-wechat.jpg";
import supportAlipay from "@/assets/images/support-alipay.jpg";

const QRS = [
  {
    key: "wechat",
    title: "微信支付",
    color: "var(--green)",
    img: supportWechat,
    alt: "微信支付收款码",
    width: 640,
    height: 872,
    hint: "打开微信「扫一扫」，或长按图片识别",
  },
  {
    key: "alipay",
    title: "支付宝",
    color: "var(--brand-1)",
    img: supportAlipay,
    alt: "支付宝收款码",
    width: 640,
    height: 960,
    hint: "打开支付宝「扫一扫」，或长按图片识别",
  },
];

export default function Support() {
  return (
    <div className="mx-auto max-w-3xl px-4 sm:px-6">
      <Reveal>
        <p className="text-sm font-medium tracking-wide" style={{ color: "var(--brand-1)" }}>
          支持我们
        </p>
        <h1 className="grad-title mt-2 text-3xl font-bold">谢谢你的支持</h1>
        <p className="mt-3 max-w-[68ch] text-sm leading-relaxed text-muted-foreground">
          「门槛之外」是个人维护的公益项目，服务器与域名都有维护成本。如果你觉得它有用，可以扫码自愿赞赏；
          赞赏不是付费服务：不解锁任何功能，也不构成任何承诺；不赞赏同样可以完整使用全部功能。
        </p>
      </Reveal>

      <Reveal stagger={60}>
        <div className="mt-6 grid max-w-xl gap-4 sm:grid-cols-2">
          {QRS.map((q) => (
            <article key={q.key} className="glass rounded-2xl p-4">
              <h2 className="text-sm font-semibold" style={{ color: q.color }}>
                {q.title}
              </h2>
              <img
                src={q.img}
                alt={q.alt}
                width={q.width}
                height={q.height}
                loading="lazy"
                decoding="async"
                className="mx-auto mt-2 w-44 rounded-xl border"
                style={{ borderColor: "var(--line)" }}
              />
              <p className="mt-2 text-center text-xs text-muted-foreground">{q.hint}</p>
            </article>
          ))}
        </div>
      </Reveal>

      <Reveal stagger={120}>
        <p className="mt-6 text-sm text-muted-foreground">
          不想破费也完全没关系——
          <Link
            to="/scan"
            className="underline decoration-dotted underline-offset-4"
            style={{ color: "var(--brand-1)" }}
          >
            去扫一条 JD
          </Link>
          就是对项目最好的支持。
        </p>
      </Reveal>
    </div>
  );
}

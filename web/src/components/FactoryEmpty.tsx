/**
 * 控制台空状态：纯文字，不用默认插画。
 */
export function FactoryEmpty({
  description = "暂无数据",
  hint,
}: {
  description?: string;
  hint?: string;
}) {
  return (
    <div className="factory-empty" role="status">
      <p className="factory-empty-title">{description}</p>
      {hint ? <p className="factory-empty-hint">{hint}</p> : null}
    </div>
  );
}

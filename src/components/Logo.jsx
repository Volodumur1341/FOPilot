export default function Logo({ subtitle }) {
  return <span className="onlyfop-logo" role="img" aria-label="onlyFOP">
    <img src="/onlyfop-icon.svg" alt="" />
    <span className="onlyfop-brand-copy">
      <span className="onlyfop-wordmark" aria-hidden="true"><span>only</span><span className="onlyfop-fop">FOP</span></span>
      {subtitle && <small className="onlyfop-subtitle">{subtitle}</small>}
    </span>
  </span>
}

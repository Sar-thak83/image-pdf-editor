export default function Art() {
  return (
    <div className="scene" aria-hidden="true">
      <svg viewBox="0 0 540 400" className="orbit">
        <ellipse
          cx="270"
          cy="213"
          rx="265"
          ry="103"
          transform="rotate(-18 270 213)"
          fill="none"
          stroke="#94baff"
          strokeDasharray="5 6"
        />
        {[
          [72, 104, 13],
          [446, 54, 10],
          [489, 277, 15],
          [106, 326, 7],
        ].map(([x, y, r]) => (
          <path
            key={x}
            transform={"translate(" + x + " " + y + ") scale(" + r / 10 + ")"}
            fill="#659aff"
            d="M0 -11 Q1 -1 10 0 Q1 1 0 11 Q-1 1 -10 0 Q-1 -1 0 -11"
          />
        ))}
        <circle cx="412" cy="339" r="5" fill="#8cb7ff" />
      </svg>
      <div className="float">
        <div className="sheet back" />
        <div className="sheet mid" />
        <div className="sheet paper">
          <i />
          <b>PDF</b>
          <span />
          <span />
          <span />
          <span />
        </div>
        <div className="picture">
          <svg viewBox="0 0 200 145">
            <defs>
              <linearGradient id="sky" x2="0" y2="1">
                <stop stopColor="#60adff" />
                <stop offset="1" stopColor="#e8f6ff" />
              </linearGradient>
              <linearGradient id="hill" x2=".4" y2="1">
                <stop stopColor="#499aff" />
                <stop offset="1" stopColor="#0641cf" />
              </linearGradient>
            </defs>
            <rect width="200" height="145" fill="url(#sky)" />
            <circle cx="145" cy="38" r="18" fill="#fff" />
            <path fill="#82b6fc" d="M0 92L63 37Q70 31 78 39L190 145H0" />
            <path
              fill="#daf0ff"
              d="M40 57L65 35Q71 30 78 39L107 67L74 51L65 59L60 51Z"
            />
            <path fill="#508df5" d="M0 108L48 69Q54 64 61 69L160 145H0" />
            <path fill="url(#hill)" d="M0 145Q65 112 126 78T200 69V145Z" />
            <path fill="#1044c6" d="M0 105Q61 116 116 145H0" />
          </svg>
        </div>
      </div>
    </div>
  );
}

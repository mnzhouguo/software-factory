export function ClusterCore() {
  return (
    <svg className="cluster-core" viewBox="0 0 240 210" aria-hidden="true">
      <defs>
        <linearGradient id="base-top" x2=".8" y2="1">
          <stop stopColor="#92deff" />
          <stop offset=".3" stopColor="#5090f0" />
          <stop offset=".72" stopColor="#233f94" />
          <stop offset="1" stopColor="#9aabff" />
        </linearGradient>
        <linearGradient id="base-edge">
          <stop stopColor="#579afb" />
          <stop offset=".15" stopColor="#1d3173" />
          <stop offset=".48" stopColor="#3d7cc9" />
          <stop offset=".5" stopColor="#86dfff" />
          <stop offset=".55" stopColor="#16387d" />
          <stop offset=".91" stopColor="#0c1b43" />
          <stop offset="1" stopColor="#6ca9ff" />
        </linearGradient>
        <linearGradient id="core-face" x1=".2" x2=".8" y2="1">
          <stop stopColor="#d1ffff" />
          <stop offset=".34" stopColor="#58e4ff" />
          <stop offset=".7" stopColor="#277dff" />
          <stop offset="1" stopColor="#8c7dff" />
        </linearGradient>
        <linearGradient id="core-right" x1=".12" x2=".95" y2=".7">
          <stop stopColor="#56d9ff" />
          <stop offset=".26" stopColor="#387ffe" />
          <stop offset=".65" stopColor="#1735ac" />
          <stop offset="1" stopColor="#7976ff" />
        </linearGradient>
        <linearGradient id="core-beam" x2="0" y2="1">
          <stop stopColor="#3ca6ff" stopOpacity="0" />
          <stop offset=".72" stopColor="#5fd5ff" stopOpacity=".42" />
          <stop offset="1" stopColor="#beffff" stopOpacity=".9" />
        </linearGradient>
        <radialGradient id="core-light">
          <stop stopColor="#afffff" />
          <stop offset=".46" stopColor="#56bbff" stopOpacity=".6" />
          <stop offset="1" stopColor="#1678ff" stopOpacity="0" />
        </radialGradient>
        <g id="core-platform">
          <path
            d="M42 107v9q0 4 6 7l65 32q7 4 14 0l65-32q6-3 6-7v-9Z"
            fill="url(#base-edge)"
            stroke="#5288d8"
          />
          <path
            d="M48 100 113 68Q120 64 127 68L192 100Q204 106 192 112L127 145Q120 149 113 145L48 112Q36 106 48 100Z"
            fill="url(#base-top)"
            stroke="#a6daff"
            strokeWidth="1.5"
          />
          <path
            d="m120 73 66 33-66 34-66-34Z"
            fill="#122964"
            stroke="#69caff"
          />
          <path
            d="m120 79 55 27-55 28-55-28Z"
            fill="#337ee5"
            stroke="#51cbff"
          />
          <path
            d="m55 119 30 15m74 0 28-14"
            stroke="#9cffff"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </g>
      </defs>
      <g transform="translate(0 17)">
        <ellipse
          cx="120"
          cy="147"
          rx="99"
          ry="42"
          fill="#071931"
          opacity=".82"
        />
        <ellipse
          cx="120"
          cy="131"
          rx="117"
          ry="52"
          fill="none"
          stroke="#80bfff"
          strokeOpacity=".35"
          strokeDasharray="2 5"
        />
        <ellipse
          cx="120"
          cy="130"
          rx="103"
          ry="44"
          fill="#3469d7"
          fillOpacity=".1"
          stroke="#68afff"
          strokeOpacity=".48"
        />
        <use href="#core-platform" y="17" />
        <use href="#core-platform" />
        <ellipse cx="120" cy="105" rx="90" ry="51" fill="url(#core-light)" />
        <path d="M61 26H179L160 105 120 126 80 105Z" fill="url(#core-beam)" />
        <path
          d="m80 105 40-20 40 20-40 21Z"
          stroke="#dcffff"
          fill="#87fdff"
          fillOpacity=".55"
        />
      </g>
      <g className="core-crystal">
        <g stroke="#dcffff" strokeLinejoin="round" strokeWidth="1.4">
          <path d="m120 12 44 24-44 24-44-24Z" fill="#b7f6ff" />
          <path d="m76 36 44 24v52L76 86Z" fill="url(#core-face)" />
          <path d="m164 36-44 24v52l44-26Z" fill="url(#core-right)" />
          <path d="m120 22 26 14-26 14-26-14Z" fill="#51bbfc" />
          <path d="m120 30 11 6-11 6-11-6Z" fill="white" />
          <path
            d="m86 53 24 13v26L86 79Z M154 53l-24 13v26l24-13Z"
            fill="#72f4ff"
            fillOpacity=".32"
          />
        </g>
        <path d="m120 60 44-24-44 76Z" fill="#7defff" opacity=".27" />
        <path d="M76 36 120 60 76 86Z" fill="#eeffff" opacity=".26" />
        <path
          d="M76 36 120 60 164 36M120 60V112"
          stroke="#fff"
          strokeWidth="2.4"
          fill="none"
        />
      </g>
      <path
        d="M65 38v28m112-16v29m-117 0v10m108-75v14"
        stroke="#95edff"
        strokeOpacity=".8"
        strokeLinecap="round"
      />
      <g fill="#dcffff">
        <circle cx="65" cy="38" r="2" />
        <circle cx="177" cy="50" r="2" />
        <circle cx="168" cy="14" r="2" />
      </g>
    </svg>
  );
}

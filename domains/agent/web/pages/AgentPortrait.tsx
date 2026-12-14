import { useId } from "react";
import type { DigitalEmployee } from "../api";

const colors = {
  teal: "#28d9bb",
  blue: "#529bff",
  amber: "#ffb643",
  violet: "#ad87ff",
  rose: "#ff869e",
  slate: "#98b4d9",
};

function Headgear({ role }: { role: string }) {
  if (/运维|驱动/.test(role))
    return (
      <g stroke="#775222" strokeWidth="1">
        <path d="M29 42C30 8 88 8 91 42Z" fill="#ffb735" />
        <path d="M54 34 51 17Q60 12 69 17L66 34" fill="#ffe088" />
        <rect x="23" y="35" width="74" height="9" rx="4.5" fill="#ffd262" />
        <path
          d="M36 29Q40 23 46 22"
          stroke="white"
          strokeWidth="3"
          strokeLinecap="round"
        />
      </g>
    );
  if (/设计|营销/.test(role))
    return (
      <g transform="rotate(-12 60 31)">
        <path
          d="M61 20 66 12"
          stroke="currentColor"
          strokeWidth="5"
          strokeLinecap="round"
        />
        <path
          d="M25 34Q11 27 40 19C69 10 94 16 94 29L90 35Z"
          fill="currentColor"
        />
        <path d="M31 33Q59 27 90 31L88 37Q57 34 31 39Z" fill="#333961" />
        <path
          d="M40 23Q50 19 58 19"
          fill="none"
          stroke="white"
          opacity=".7"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <path d="m78 20 2 4 4 1-4 2-2 4-2-4-4-2 4-1Z" fill="#fff" />
      </g>
    );
  if (/质量|认证/.test(role))
    return (
      <g>
        <path
          d="M29 33 19 15Q19 11 25 14L45 26M91 33 101 15Q101 11 95 14L75 26"
          fill="currentColor"
          stroke="#fff"
          strokeWidth="2"
        />
        <path
          d="M60 15 73 20 71 32 60 40 49 32 47 20Z"
          fill="#324864"
          stroke="currentColor"
          strokeWidth="3"
        />
        <path
          d="m55 27 4 4 7-9"
          stroke="white"
          strokeWidth="3"
          fill="none"
          strokeLinecap="round"
        />
      </g>
    );
  if (/方案|框架|发布/.test(role))
    return (
      <g fill="currentColor" stroke="#eaf6ff" strokeWidth="2">
        <path d="M43 30 27 11 31 31 49 38ZM77 30 93 11 89 31 71 38Z" />
        <path d="m60 15 11 12-11 12-11-12Z" />
        <path d="m60 20 0 13 6-6Z" fill="white" stroke="none" />
      </g>
    );
  if (/共建|反馈/.test(role))
    return (
      <g fill="currentColor">
        <path d="M60 26C39 28 37 17 37 12Q57 10 60 26M60 26Q61 6 81 8Q81 24 60 26" />
        <path d="M60 30V20" stroke="currentColor" strokeWidth="4" />
      </g>
    );
  return (
    <g>
      <path d="m60 26 0-13" stroke="#b9d4ee" strokeWidth="4" />
      <circle
        cx="60"
        cy="11"
        r="6"
        fill="currentColor"
        stroke="#e5f7ff"
        strokeWidth="1.5"
      />
      <circle cx="58" cy="9" r="2" fill="white" />
    </g>
  );
}

export function AgentPortrait({ employee }: { employee: DigitalEmployee }) {
  const id = useId();
  const paint = (name: string) => "url(#" + id + name + ")";
  const { role, avatar } = employee;
  return (
    <svg
      viewBox="0 0 120 138"
      className="agent-portrait"
      aria-hidden="true"
      style={{ color: colors[avatar] }}
    >
      <defs>
        <radialGradient id={id + "shell"} cx=".37" cy=".21" r=".83">
          <stop stopColor="#fff" />
          <stop offset=".42" stopColor="#edf6ff" />
          <stop offset=".72" stopColor="#aec6e2" />
          <stop offset=".92" stopColor="#526d99" />
          <stop offset="1" stopColor="#93c6fa" />
        </radialGradient>
        <linearGradient id={id + "joint"} x2="0" y2="1">
          <stop stopColor="#5d7ba4" />
          <stop offset=".55" stopColor="#182641" />
          <stop offset="1" stopColor="#345783" />
        </linearGradient>
        <linearGradient id={id + "trim"} x2=".15" y2="1">
          <stop stopColor="#fff" />
          <stop offset=".25" stopColor="currentColor" />
          <stop offset=".75" stopColor="currentColor" />
          <stop offset="1" stopColor="#37456b" />
        </linearGradient>
        <radialGradient id={id + "glass"} cx=".35" cy=".2" r=".85">
          <stop stopColor="#395a85" />
          <stop offset=".45" stopColor="#112039" />
          <stop offset=".84" stopColor="#060f24" />
          <stop offset="1" stopColor="#174675" />
        </radialGradient>
        <radialGradient id={id + "light"}>
          <stop stopColor="currentColor" stopOpacity=".68" />
          <stop offset="1" stopColor="currentColor" stopOpacity="0" />
        </radialGradient>
      </defs>
      <g fill={paint("shell")}>
        <path d="M37 102h46v23H66v-5H54v5H37Z" fill={paint("joint")} />
        {[0, 1].map((side) => (
          <g
            key={side}
            transform={side ? "translate(120 0) scale(-1 1)" : undefined}
          >
            <rect
              x="33"
              y="119"
              width="24"
              height="15"
              rx="7"
              fill={paint("joint")}
            />
            <rect x="31" y="116" width="26" height="15" rx="7" />
            <ellipse cx="32" cy="94" rx="12" ry="10" fill={paint("joint")} />
            <g transform="rotate(22 28 99)">
              <rect
                x="20"
                y="97"
                width="15"
                height="19"
                rx="7"
                fill={paint("joint")}
              />
              <rect x="17" y="85" width="21" height="26" rx="10" />
              <path
                d="M18 99Q26 104 37 100L36 104Q28 108 19 103Z"
                fill={paint("trim")}
              />
            </g>
            <rect
              x="12"
              y="43"
              width="21"
              height="32"
              rx="10"
              fill={paint("joint")}
            />
            <rect
              x="10"
              y="46"
              width="18"
              height="26"
              rx="8"
              fill={paint("trim")}
            />
            <path
              d="M14 52v9"
              stroke="#e3ffff"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
          </g>
        ))}
        <rect x="35" y="81" width="50" height="37" rx="16" />
        <path d="M35 86Q60 97 85 86L83 96Q60 106 37 96Z" fill={paint("trim")} />
        <path
          d="M36 88Q60 98 84 88"
          stroke="#233b60"
          strokeWidth="6"
          fill="none"
          opacity=".52"
        />
        <rect
          x="49"
          y="101"
          width="22"
          height="10"
          rx="5"
          fill={paint("joint")}
        />
        <path
          d="M56 106h8"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <path
          d="M21 57C21 31 35 22 60 22S99 31 99 57 87 89 60 89 21 83 21 57Z"
          stroke="#c5e4ff"
          strokeWidth="1.4"
        />
        <path
          d="M29 40Q36 26 56 26"
          stroke="white"
          strokeWidth="4"
          strokeLinecap="round"
          fill="none"
        />
        <g className="agent-visor">
          <path
            d="M28 59Q28 40 46 40H74Q92 40 92 59C92 74 84 79 60 79S28 74 28 59Z"
            fill={paint("glass")}
            stroke="#708bb0"
            strokeWidth="2.5"
          />
          <path
            d="M32 56Q34 43 47 43H73Q82 43 86 50Q63 47 32 62Z"
            fill="#bedafc"
            opacity=".16"
          />
          <path
            d="M34 51Q37 44 48 44"
            fill="none"
            stroke="white"
            strokeOpacity=".65"
            strokeWidth="2"
            strokeLinecap="round"
          />
          {[47, 73].map((x) => (
            <g key={x}>
              <ellipse cx={x} cy="59" rx="12" ry="15" fill={paint("light")} />
              {/设计|运营|营销/.test(role) ? (
                <path
                  d={`M${x - 5} 61q5-10 10 0`}
                  fill="none"
                  stroke="#d9ffff"
                  strokeWidth="4"
                  strokeLinecap="round"
                />
              ) : (
                <rect
                  x={x - 3.4}
                  y="52"
                  width="6.8"
                  height="14"
                  rx="3.4"
                  fill="#e1ffff"
                />
              )}
            </g>
          ))}
          <path
            d="M56 69Q60 72 64 69"
            stroke="#9decff"
            strokeWidth="2"
            strokeLinecap="round"
            fill="none"
          />
          {/产品|框架|认证|驱动/.test(role) && (
            <g stroke="currentColor" fill="none" strokeWidth="1.7">
              <rect x="34" y="48" width="23" height="20" rx="8" />
              <rect x="63" y="48" width="23" height="20" rx="8" />
              <path d="M57 55h6" />
            </g>
          )}
        </g>
        {/应用|运营|市场/.test(role) && (
          <path
            d="M100 62Q101 78 80 79"
            fill="none"
            stroke="currentColor"
            strokeWidth="4"
            strokeLinecap="round"
          />
        )}
      </g>
      <Headgear role={role} />
    </svg>
  );
}

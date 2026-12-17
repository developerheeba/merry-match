export function Scene() {
  return (
    <svg
      className="scene"
      viewBox="0 0 560 484"
      role="img"
      aria-label="Santa with a tower of wrapped presents in a snowy evergreen forest"
    >
      <defs>
        <linearGradient id="sky" x2="0" y2="1">
          <stop stopColor="#0b4942" />
          <stop offset="1" stopColor="#64b39e" />
        </linearGradient>
        <linearGradient id="red" x2=".8" y2=".8">
          <stop stopColor="#fa5845" />
          <stop offset="1" stopColor="#bc192d" />
        </linearGradient>
        <g id="pine" fill="#115848">
          <path d="M0 0L-27 63H-17L-40 104H-25L-52 152Q0 164 52 152L26 104H40L17 63H27Z" />
          <path
            fill="#e5f6e8"
            d="M0 0L-23 54L-6 43L0 49L9 40L21 49ZM-19 69L-35 95L-16 89L-5 95L12 83L32 92L17 63L21 77L-6 84Z"
          />
        </g>
        <path
          id="star"
          d="M0 -16Q2 0 13 0Q2 1 0 16Q-2 1 -13 0Q-2 0 0 -16"
          fill="#ffcb53"
        />
        <g id="parcel">
          <rect width="112" height="86" rx="5" />
          <path fill="#000" opacity=".12" d="M0 0H112V86H86V22H0Z" />
          <rect x="-5" y="-5" width="122" height="23" rx="4" />
          <path
            d="M56 -5Q-4 -48 23 -48Q44 -49 56 -5Q77 -54 96 -44Q113 -25 56 -5"
            fill="none"
            stroke="#ffcb57"
            strokeWidth="9"
          />
          <path d="M47 -5H65V86H47Z" fill="#ffca55" />
        </g>
      </defs>
      <circle cx="282" cy="246" r="210" fill="url(#sky)" />
      {Array.from({ length: 80 }, (_, i) => (
        <circle
          key={i}
          cx={282 + Math.cos(i * 2.4) * Math.sqrt(i) * 22}
          cy={246 + Math.sin(i * 2.4) * Math.sqrt(i) * 22}
          r={(i % 3) + 1}
          fill="white"
          opacity=".8"
        />
      ))}
      <g fill="#fff3c7">
        <circle cx="396" cy="127" r="32" />
        <circle cx="396" cy="127" r="42" opacity=".12" />
      </g>
      <use href="#pine" transform="translate(136 157) scale(1.38)" />
      <use href="#pine" transform="translate(430 190) scale(1.1)" />
      <use href="#pine" transform="translate(481 211) scale(1.17)" />
      <use href="#pine" transform="translate(70 245) scale(.95)" />
      <ellipse cx="280" cy="401" rx="243" ry="50" fill="#deeee6" />
      <ellipse cx="268" cy="398" rx="218" ry="37" fill="white" />
      <ellipse cx="283" cy="419" rx="173" ry="17" fill="#a8cfc4" opacity=".6" />
      <g transform="rotate(-7 260 245)">
        <path
          fill="url(#red)"
          d="M128 394Q112 276 215 243H310Q407 288 388 409Z"
        />
        <path
          fill="#fffcf1"
          d="M173 190C125 204 160 249 167 250Q148 278 189 292Q180 335 253 361Q330 336 328 310Q364 307 350 262Q382 229 341 185Z"
        />
        <rect x="178" y="153" width="162" height="119" rx="58" fill="#ffbe91" />
        <g fill="#f78470">
          <ellipse cx="204" cy="230" rx="19" ry="12" />
          <ellipse cx="314" cy="230" rx="19" ry="12" />
        </g>
        <path
          d="M208 193Q220 184 231 190M285 190Q301 183 311 194"
          stroke="white"
          strokeWidth="10"
          strokeLinecap="round"
          fill="none"
        />
        <g fill="#243632">
          <ellipse cx="221" cy="211" rx="5" ry="8" />
          <ellipse cx="298" cy="211" rx="5" ry="8" />
          <ellipse cx="259" cy="265" rx="18" ry="19" />
        </g>
        <path
          fill="white"
          d="M259 233Q232 223 211 244Q200 253 181 242Q196 294 258 258Q315 294 337 242Q317 253 306 244Q282 222 259 233"
        />
        <ellipse cx="259" cy="232" rx="22" ry="15" fill="#f36e5a" />
        <path
          fill="url(#red)"
          d="M166 164Q160 93 258 68Q340 43 376 177L329 149Z"
        />
        <path fill="#ab1731" d="M327 145Q316 103 293 97L305 147Z" />
        <path
          d="M169 165Q244 131 342 163"
          stroke="#fffef2"
          strokeWidth="42"
          strokeLinecap="round"
          fill="none"
        />
        <circle cx="372" cy="176" r="26" fill="white" />
      </g>
      <use
        href="#parcel"
        transform="translate(316 306) rotate(6) scale(1.23)"
        fill="#147962"
      />
      <use
        href="#parcel"
        transform="translate(182 322) rotate(-5) scale(1.32)"
        fill="url(#red)"
      />
      <use
        href="#parcel"
        transform="translate(89 351) rotate(5) scale(.82)"
        fill="#218b80"
      />
      <use
        href="#parcel"
        transform="translate(389 370) rotate(-6) scale(.77)"
        fill="#ef4141"
      />
      {[
        [84, 132],
        [154, 60],
        [476, 133],
        [502, 185],
        [53, 206],
        [360, 49],
        [525, 345],
        [37, 370],
        [142, 465],
        [436, 454],
      ].map(([x, y], i) => (
        <use key={i} href="#star" x={x} y={y} />
      ))}
      {[
        [115, 125, "#ed4340"],
        [455, 83, "#ed4340"],
        [497, 144, "#ecac35"],
      ].map(([x, y, c]) => (
        <g key={x} transform={"translate(" + x + " " + y + ")"}>
          <path stroke="#c1974f" d="M0 -80V0" />
          <rect x="-5" y="-20" width="10" height="9" fill="#cd9947" />
          <circle r="15" fill={String(c)} />
          <path
            stroke="#fff2c0"
            fill="none"
            strokeWidth="3"
            d="M-14 -3L-7 3L0 -3L7 3L14 -3"
          />
        </g>
      ))}
    </svg>
  );
}

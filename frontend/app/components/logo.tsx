import React, { FC } from 'react'

interface LogoProps {
    size?: number
}

const Logo: FC<LogoProps> = ({ size = 24 }) => {
    return (
        <svg width={size} height={size} viewBox="0 0 640 640" fill="none" xmlns="http://www.w3.org/2000/svg">
            <g clipPath="url(#clip0_8_131)">
                <path d="M238.005 280.932C238.002 275.407 242.48 271 248.005 271H293.5C299.023 271 303.5 275.477 303.5 281V381C303.5 386.523 307.977 391 313.5 391H345C383.804 385.719 407 354.657 407 320C407 277.752 377.556 252.961 345 249H222.856C216.085 249 209.774 245.574 206.085 239.897L181.561 202.154C177.233 195.494 182.023 186.69 189.965 186.705L345 187C418.991 193.601 463.356 249.036 465 320C465 391.624 422.608 447.719 345 453H248.069C242.519 453 238.018 448.564 238.024 443.014C238.064 410.257 238.021 312.48 238.005 280.932Z" fill="url(#paint0_linear_8_131)" />
                <path d="M200 25H440C536.65 25 615 103.35 615 200V440C615 536.65 536.65 615 440 615H200C103.35 615 25 536.65 25 440V200C25 103.35 103.35 25 200 25Z" strokeWidth="50" stroke="url(#paint1_linear_8_131)" />
            </g>
            <defs>
                <linearGradient id="paint0_linear_8_131" x1="160" y1="160.001" x2="454.283" y2="425.615" gradientUnits="userSpaceOnUse">
                    <stop stopColor="#00FFE1" />
                    <stop offset="1" stopColor="#0095FF" />
                </linearGradient>
                <linearGradient id="paint1_linear_8_131" x1="320" y1="0" x2="320" y2="640" gradientUnits="userSpaceOnUse">
                    <stop stopColor="#00FFE1" />
                    <stop offset="1" stopColor="#0095FF" />
                </linearGradient>
                <clipPath id="clip0_8_131">
                    <rect width="640" height="640" fill="white" />
                </clipPath>
            </defs>
        </svg>
    )
}

export default Logo
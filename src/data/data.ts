export const fakeDataChartTwo = {
    performance: {
        gains: 1500, losses: -400, net: 1100,
        instruments: [
            { symbol: "BTC-USD", gains: 1500, losses: -100, net: 1400, count: 2 },
            { symbol: "AAPL", gains: 0, losses: -300, net: -300, count: 1 },
        ],
        exits: [
            { id: "sample-1", symbol: "BTC-USD", date: "2024-11-04", pnl: 1500 },
            { id: "sample-2", symbol: "AAPL", date: "2024-11-05", pnl: -300 },
            { id: "sample-3", symbol: "BTC-USD", date: "2024-11-06", pnl: -100 },
        ],
        weekdays: [
            { day: "Sun", gains: 0, losses: 0, net: 0, count: 0 },
            { day: "Mon", gains: 1500, losses: 0, net: 1500, count: 1 },
            { day: "Tue", gains: 0, losses: -300, net: -300, count: 1 },
            { day: "Wed", gains: 0, losses: -100, net: -100, count: 1 },
            { day: "Thu", gains: 0, losses: 0, net: 0, count: 0 },
            { day: "Fri", gains: 0, losses: 0, net: 0, count: 0 },
            { day: "Sat", gains: 0, losses: 0, net: 0, count: 0 },
        ],
    },
    chartOne: {
        capitalChanges: [300, 330, 320, 325, 350, 370],
        dateLabels: [
            "07/2024",
            "08/2024",
            "09/2024",
            "10/2024",
            "11/2024",
            "12/2024",
        ],
        sp500Alternative: [300, 310, 320, 330, 340, 350],
    },
    chartTwo: {
        topTrades: [
            { id: 0, value: 40, label: "Bitcoin" },
            { id: 1, value: 35, label: "S&P500" },
            { id: 2, value: 15, label: "Apple inc." },
            { id: 3, value: 10, label: "Other" },
        ],
    },
    chartThree: {
        results: [780, 725, 700, 580, 490, 420, 400],
        dates: ["20/10", "11/11", "02/01", "21/06", "24/06", "15/02", "16/11"],
    },
    chartFour: [
        {
            data: [4, 2, 1, 0, 6, 4, 1],
            color: "#9999FF",
            label: "Bitcoin",
        },
        {
            data: [1, 6, 3, 3, 5, 1, 6],
            color: "#FAC666",
            label: "S&P500",
        },
        {
            data: [2, 5, 6, 1, 2, 3, 3],
            color: "#E16540",
            label: "Apple inc.",
        },
    ],
};

export const daysOfTheWeek = [
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
    "Sunday",
];

export const months = [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
];

export const tradingData = [
    { date: new Date(2024, 0, 1), capital: 0 },
    { date: new Date(2024, 0, 2), capital: -871.12 },
    { date: new Date(2024, 0, 3), capital: -637.54 },
    { date: new Date(2024, 0, 4), capital: 741.44 },
    { date: new Date(2024, 0, 5), capital: 2521.0 },
    { date: new Date(2024, 0, 6), capital: 3110.25 },
    { date: new Date(2024, 0, 7), capital: 2356.32 },
    { date: new Date(2024, 0, 8), capital: 1962.24 },
    { date: new Date(2024, 0, 9), capital: 3022.83 },
    { date: new Date(2024, 0, 10), capital: 4335.41 },
    { date: new Date(2024, 0, 11), capital: 4053.88 },
    { date: new Date(2024, 0, 12), capital: 4419.47 },
    { date: new Date(2024, 0, 13), capital: 3811.4 },
    { date: new Date(2024, 0, 14), capital: 3004.75 },
    { date: new Date(2024, 0, 15), capital: 2434.32 },
    { date: new Date(2024, 0, 16), capital: 190.34 },
    { date: new Date(2024, 0, 17), capital: -705.49 },
    { date: new Date(2024, 0, 18), capital: -1932.3 },
    { date: new Date(2024, 0, 19), capital: -1788.8 },
    { date: new Date(2024, 0, 20), capital: -2186.48 },
    { date: new Date(2024, 0, 21), capital: 1731.26 },
    { date: new Date(2024, 0, 22), capital: 1631.06 },
    { date: new Date(2024, 0, 23), capital: 1718.31 },
    { date: new Date(2024, 0, 24), capital: 2881.84 },
    { date: new Date(2024, 0, 25), capital: 2524.33 },
    { date: new Date(2024, 0, 26), capital: 3690.91 },
    { date: new Date(2024, 0, 27), capital: 3176.76 },
    { date: new Date(2024, 0, 28), capital: 4498.74 },
    { date: new Date(2024, 0, 29), capital: 4800.58 },
    { date: new Date(2024, 0, 30), capital: 4780.6 },
    { date: new Date(2024, 0, 31), capital: 6830.76 },
    { date: new Date(2024, 1, 1), capital: 18924.17 },
    { date: new Date(2024, 1, 2), capital: 19875.28 },
    { date: new Date(2024, 1, 3), capital: 21113.32 },
    { date: new Date(2024, 1, 4), capital: 20484.91 },
    { date: new Date(2024, 1, 5), capital: 21290.3 },
    { date: new Date(2024, 1, 6), capital: 20923.12 },
    { date: new Date(2024, 1, 7), capital: 20301.09 },
    { date: new Date(2024, 1, 8), capital: 19809.17 },
    { date: new Date(2024, 1, 9), capital: 20429.45 },
    { date: new Date(2024, 1, 10), capital: 21780.85 },
    { date: new Date(2024, 1, 11), capital: 22852.04 },
    { date: new Date(2024, 1, 12), capital: 24078.58 },
    { date: new Date(2024, 1, 13), capital: 25670.97 },
    { date: new Date(2024, 1, 14), capital: 25631.31 },
    { date: new Date(2024, 1, 15), capital: 26767.16 },
    { date: new Date(2024, 1, 16), capital: 26546.38 },
    { date: new Date(2024, 1, 17), capital: 26996.8 },
    { date: new Date(2024, 1, 18), capital: 28858.34 },
    { date: new Date(2024, 1, 19), capital: 29642.08 },
    { date: new Date(2024, 1, 20), capital: 31240.34 },
    { date: new Date(2024, 1, 21), capital: 29996.8 },
    { date: new Date(2024, 1, 22), capital: 28858.34 },
    { date: new Date(2024, 1, 23), capital: 29642.08 },
    { date: new Date(2024, 1, 24), capital: 31240.34 },
];

export const otherData = {
    chartOne: {
        succesfullPositions: 41,
        allPositions: 1100,
    },
    chartTwo: {
        succesfullBuyPositions: 62,
        allBuyPositions: 654,
    },
    chartThree: {
        succesfullSellPositions: 24,
        allSellPositions: 446,
    },
    chartFour: {
        allBuyPositions: 654,
        averageBuyPositionsPerMonth: 48,
    },
    chartFive: {
        allSellPositions: 446,
        averageSellPositionsPerMonth: 32,
    },
    chartSix: {
        averageTimeInBuyPosition: 18,
        averageTimeInSellPosition: 3,
    },
    chartSeven: {
        sequenceProfitable: 5,
        sequenceLost: 7,
    },
};

export const userReviews = [
    {
        name: "Jennifer",
        review: "My entries and exits are more calculated now, thanks to the transparency this journal brings to my process.",
        image: "/fake-user-images/fake-user-14.jpeg",
    },
    {
        name: "Omar",
        review: "This journal's clear insights and straightforward approach help me evolve and stay profitable long-term.",
        image: "/fake-user-images/fake-user-1.jpeg",
    },

    {
        name: "Sang-Hoon",
        review: "With clear metrics and historical overviews, I've become more confident and consistent in my trading decisions.",
        image: "/fake-user-images/fake-user-4.jpeg",
    },
    {
        name: "Marek",
        review: "Being able to revisit trades and note my emotions at the time has significantly improved my outcomes.",
        image: "/fake-user-images/fake-user-2.jpeg",
    },
    {
        name: "Hiroshi",
        review: "I appreciate the step-by-step trade tracking; it keeps me disciplined and focused on continuous improvement.",
        image: "/fake-user-images/fake-user-9.jpeg",
    },
    {
        name: "Chen",
        review: "This platform's intuitive layout and analytics ensure I learn from each trade and refine my strategy.",
        image: "/fake-user-images/fake-user-12.jpeg",
    },
    {
        name: "Ayu",
        review: "The performance charts and daily summaries have helped me identify patterns I never noticed before.",
        image: "/fake-user-images/fake-user-10.jpeg",
    },
    {
        name: "Natalia",
        review: "This journal makes it easy to dissect my best and worst trades, guiding me towards more reliable strategies.",
        image: "/fake-user-images/fake-user-15.jpeg",
    },
    {
        name: "Dmitri",
        review: "The detailed filters and tagging features help me spot trends and adapt to market shifts much faster.",
        image: "/fake-user-images/fake-user-3.jpeg",
    },
    {
        name: "Emily",
        review: "The combination of visual data and written notes allows me to refine my technique and stay profitable.",
        image: "/fake-user-images/fake-user-7.jpeg",
    },
    {
        name: "Aisha",
        review: "It's like having a personal coach; the clarity and organization provided have boosted both my profits and confidence.",
        image: "/fake-user-images/fake-user-11.jpeg",
    },
    {
        name: "Arjun",
        review: "The structured approach this journal offers has turned my random notes into actionable trading insights.",
        image: "/fake-user-images/fake-user-5.jpeg",
    },
    {
        name: "Michael",
        review: "I love the intuitive dashboards; they make reviewing past trades straightforward and incredibly useful.",
        image: "/fake-user-images/fake-user-6.jpeg",
    },
    {
        name: "David",
        review: "The analytical tools help me see where I went wrong and how I can capitalize on my strengths, improving my trading confidence.",
        image: "/fake-user-images/fake-user-13.jpeg",
    },
    {
        name: "Todd",
        review: "With clear performance tracking, I know exactly where I stand and what I need to adjust in my methods.",
        image: "/fake-user-images/fake-user-8.jpeg",
    },
];

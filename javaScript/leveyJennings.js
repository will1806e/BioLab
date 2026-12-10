// O bundle oficial fica no projeto para usar o mesmo Chart.js localmente e na Vercel.
import './vendor/chartjs/chart.umd.js';
import {formatDate, formatNumber, formatRule} from './app.js';

const bands = [
    {label: 'Até 1 DP', color: '#16774f'},
    {label: 'Acima de 1 até 2 DP', color: '#d4a008'},
    {label: 'Acima de 2 até 3 DP', color: '#dc6416'},
    {label: 'Acima de 3 DP', color: '#bf2636'}
];

const meanColor = '#75369c';

function meanLabel(value) {
    const label = formatNumber(value);
    const font = '600 12px sans-serif';
    return {
        id: 'meanLabel',
        beforeLayout(chart) {
            const {ctx} = chart;
            ctx.save();
            ctx.font = font;
            chart.options.layout.padding.right = Math.ceil(ctx.measureText(label).width) + 10;
            ctx.restore();
        },
        afterDatasetsDraw({ctx, chartArea, scales}) {
            ctx.save();
            ctx.font = font;
            ctx.fillStyle = meanColor;
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            ctx.fillText(label, chartArea.right + 5, scales.y.getPixelForValue(value));
            ctx.restore();
        }
    };
}

function bandIndex(run) {
    const distance = Math.abs(run.z);
    return distance > 3 ? 3 : distance > 2 ? 2 : distance > 1 ? 1 : 0;
}

// O limiar inclui a fronteira. O status Westgard gravado continua no tooltip.
function visualAlert(run, series) {
    const distance = series.nivel_visual * series.desvio;
    return run.resultado <= series.alvo - distance || run.resultado >= series.alvo + distance;
}

export function drawLeveyJennings(canvas, series, showMean = false) {
    const runs = series.corridas;
    const colors = runs.map(run => bands[bandIndex(run)].color);
    const right = runs.length + 1;
    // Mantém o alvo no centro mesmo quando uma corrida ultrapassa ±3 DP.
    let radius = 3 * series.desvio;
    for (const run of runs) radius = Math.max(radius, Math.abs(run.resultado - series.alvo));
    for (const limit of [series.limite_min, series.limite_max]) {
        if (limit != null) radius = Math.max(radius, Math.abs(limit - series.alvo));
    }
    radius *= 1.05;
    // Cada referência tem duas extremidades para atravessar inclusive uma série de um ponto.
    function guide(label, value, color, dash) {
        return {label, data: [{x: 0, y: value}, {x: right, y: value}],
            borderColor: color, borderDash: dash, borderWidth: 1.5, pointRadius: 0,
            pointHoverRadius: 0, pointHitRadius: 0, order: 1};
    }
    const guides = series.limites.map(({sigma, valor}) => guide(
        sigma === 0 ? 'Alvo' : `${sigma > 0 ? '+' : ''}${sigma} DP`, valor,
        ['#265c85', '#648291', '#b37619', '#b73f47'][Math.abs(sigma)], sigma === 0 ? [] : [5, 4]));
    for (const [field, label] of [['limite_min', 'Bula mín.'], ['limite_max', 'Bula máx.']]) {
        if (series[field] != null) guides.push(guide(label, series[field], '#775193', [2, 3]));
    }
    if (showMean) {
        const meanGuide = guide('Média observada', series.estatisticas.media, meanColor, [1, 6]);
        guides.push({...meanGuide, borderCapStyle: 'round', borderWidth: 3, order: 0});
        canvas.setAttribute('aria-label', `${canvas.getAttribute('aria-label')} Média observada: ${formatNumber(series.estatisticas.media)} ${series.unidade}.`);
    }
    return new globalThis.Chart(canvas, {
        type: 'line',
        plugins: showMean ? [meanLabel(series.estatisticas.media)] : [],
        data: {datasets: [{
            label: 'Resultado',
            data: runs.map((run, i) => ({x: i + 1, y: run.resultado})),
            borderColor: '#718496', borderWidth: 1.5,
            pointRadius: runs.map(run => (runs.length > 100 ? 3 : 5) + bandIndex(run)),
            pointBackgroundColor: colors, pointHoverBackgroundColor: colors, pointHoverRadius: 9,
            pointBorderColor: runs.map(run => visualAlert(run, series) ? '#243748' : '#fff'),
            pointBorderWidth: runs.map(run => visualAlert(run, series) ? 2 : 1),
            pointHitRadius: 5
        }, ...guides]},
        options: {
            responsive: true, maintainAspectRatio: false, animation: false, locale: 'pt-BR',
            layout: {padding: {right: 0}},
            scales: {
                x: {type: 'linear', min: 0, max: right, title: {display: true, text: 'Corrida'},
                    ticks: {precision: 0, maxTicksLimit: 12, callback: value => value > 0 && value < right ? value : ''}},
                y: {min: series.alvo - radius, max: series.alvo + radius, title: {display: true, text: `Resultado (${series.unidade})`}}
            },
            plugins: {
                legend: {position: 'bottom', onClick: () => {}, labels: {usePointStyle: true, boxWidth: 10,
                    generateLabels: () => bands.map(band => ({text: band.label, fillStyle: band.color,
                        strokeStyle: band.color, pointStyle: 'circle'}))}},
                tooltip: {filter: item => item.datasetIndex === 0, callbacks: {
                    title: ([item]) => item ? `Corrida ${item.parsed.x} · ${formatDate(runs[item.dataIndex].criado_em)}` : '',
                    label: item => {
                        const run = runs[item.dataIndex];
                        return [`${formatNumber(run.resultado)} ${series.unidade} · ${formatNumber(run.z)} DP`,
                            `Westgard: ${run.status}`, ...run.regras.map(formatRule), ...(run.fora_bula ? ['Fora da bula'] : [])];
                    }
                }}
            }
        }
    });
}

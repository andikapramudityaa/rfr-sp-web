(function () {
    const root = document.documentElement;

    function isDarkMode() {
        return root.classList.contains('dark');
    }

    function updateToggleState() {
        const dark = isDarkMode();
        document.querySelectorAll('#theme-toggle, [data-theme-toggle]').forEach((button) => {
            button.setAttribute('aria-pressed', dark ? 'true' : 'false');
            button.title = dark ? 'Switch to light mode' : 'Switch to dark mode';
            button.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
        });
    }

    function applyTheme(theme, persist = true) {
        const dark = theme === 'dark';
        root.classList.toggle('dark', dark);
        if (persist) {
            try {
                localStorage.setItem('theme', dark ? 'dark' : 'light');
            } catch (e) {}
        }
        updateToggleState();
        document.dispatchEvent(new CustomEvent('themechange', { detail: { theme: dark ? 'dark' : 'light' } }));
    }

    function toggleTheme() {
        applyTheme(isDarkMode() ? 'light' : 'dark');
    }

    window.isDarkMode = isDarkMode;
    window.applyTheme = applyTheme;
    window.toggleTheme = toggleTheme;

    window.getChartTheme = function () {
        const dark = isDarkMode();
        return {
            isDark: dark,
            textColor: dark ? '#e5e7eb' : '#374151',
            titleColor: dark ? '#f3f4f6' : '#374151',
            gridColor: dark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(0, 0, 0, 0.1)',
            zerolineColor: dark ? 'rgba(255, 255, 255, 0.2)' : 'rgba(0, 0, 0, 0.15)',
            lineColor: dark ? 'rgba(255, 255, 255, 0.25)' : 'rgba(0, 0, 0, 0.15)',
            paperBgColor: 'rgba(0, 0, 0, 0)',
            plotBgColor: 'rgba(0, 0, 0, 0)',
            legendBgColor: 'rgba(0, 0, 0, 0)',
            hoverBgColor: dark ? '#1f2937' : '#ffffff',
            hoverBorderColor: dark ? '#4b5563' : '#e5e7eb',
            hoverFontColor: dark ? '#f3f4f6' : '#111827',
        };
    };

    window.applyPlotlyTheme = function (plotDiv) {
        if (!plotDiv || !window.Plotly || !plotDiv.data) return;
        const theme = window.getChartTheme();
        try {
            window.Plotly.relayout(plotDiv, {
                paper_bgcolor: theme.paperBgColor,
                plot_bgcolor: theme.plotBgColor,
                'font.color': theme.textColor,
                'title.font.color': theme.titleColor,
                'legend.font.color': theme.textColor,
                'legend.bgcolor': theme.legendBgColor,
                'xaxis.gridcolor': theme.gridColor,
                'xaxis.zerolinecolor': theme.zerolineColor,
                'xaxis.linecolor': theme.lineColor,
                'xaxis.tickfont.color': theme.textColor,
                'xaxis.title.font.color': theme.textColor,
                'yaxis.gridcolor': theme.gridColor,
                'yaxis.zerolinecolor': theme.zerolineColor,
                'yaxis.linecolor': theme.lineColor,
                'yaxis.tickfont.color': theme.textColor,
                'yaxis.title.font.color': theme.textColor,
                'hoverlabel.bgcolor': theme.hoverBgColor,
                'hoverlabel.bordercolor': theme.hoverBorderColor,
                'hoverlabel.font.color': theme.hoverFontColor
            });
        } catch (e) {
            console.warn('Could not apply chart theme:', e);
        }
    };

    document.addEventListener('click', (event) => {
        const trigger = event.target.closest('#theme-toggle, [data-theme-toggle]');
        if (trigger) {
            toggleTheme();
        }
    });

    document.addEventListener('themechange', () => {
        document.querySelectorAll('.js-plotly-plot').forEach((plotDiv) => {
            window.applyPlotlyTheme(plotDiv);
        });
    });

    // Follow system preference changes when the user has not chosen a theme explicitly.
    try {
        const media = window.matchMedia('(prefers-color-scheme: dark)');
        const storedTheme = () => {
            try {
                return localStorage.getItem('theme');
            } catch (e) {
                return null;
            }
        };
        const handlePreference = (event) => {
            if (!storedTheme()) {
                applyTheme(event.matches ? 'dark' : 'light', false);
            }
        };
        if (media.addEventListener) {
            media.addEventListener('change', handlePreference);
        } else if (media.addListener) {
            media.addListener(handlePreference);
        }
    } catch (e) {}

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', updateToggleState);
    } else {
        updateToggleState();
    }
})();

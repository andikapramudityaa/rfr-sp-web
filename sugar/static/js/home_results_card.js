document.addEventListener('DOMContentLoaded', function () {
    // --- Results Fetching and Rendering ---
    const resultsContainer = document.getElementById('results-container');
    let currentProvince = "All";
    let plotTabBtn, tableTabBtn, plotContainer, tableContainer, tableHasBeenLoaded = false;

    if (!resultsContainer) {
        console.warn('Results container not found. Skipping results rendering.');
        return;
    }

    const predictionResultsUrl = resultsContainer.dataset.resultsUrl;
    const predictionTableUrl = resultsContainer.dataset.tableUrl;
    let activeTab = 'plot'; // Initialize active tab

    function switchTab(tabName) {
        if (tabName === 'plot') {
            tableContainer.classList.add('hidden');
            plotContainer.classList.remove('hidden');
            plotTabBtn.className = 'px-3.5 py-1 text-xs font-semibold rounded-lg transition-all duration-150 bg-white dark:bg-gray-700 text-indigo-600 dark:text-indigo-300 shadow-sm cursor-pointer';
            tableTabBtn.className = 'px-3.5 py-1 text-xs font-medium rounded-lg transition-all duration-150 text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100 cursor-pointer';
            activeTab = 'plot';
        } else if (tabName === 'table') {
            plotContainer.classList.add('hidden');
            tableContainer.classList.remove('hidden');
            tableTabBtn.className = 'px-3.5 py-1 text-xs font-semibold rounded-lg transition-all duration-150 bg-white dark:bg-gray-700 text-indigo-600 dark:text-indigo-300 shadow-sm cursor-pointer';
            plotTabBtn.className = 'px-3.5 py-1 text-xs font-medium rounded-lg transition-all duration-150 text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100 cursor-pointer';
            activeTab = 'table';
            if (!tableHasBeenLoaded) {
                fetchAndRenderTable();
                tableHasBeenLoaded = true;
            }
        }
    }

    function fetchAndRenderResults() {
        resultsContainer.innerHTML = `
            <div class="flex flex-col items-center justify-center p-4 bg-white dark:bg-gray-900 rounded-2xl shadow-md h-96">
                <svg class="animate-spin h-8 w-8 text-indigo-600 mb-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                    <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
                <p class="text-center text-lg font-medium text-gray-700 dark:text-gray-300">Generating prediction results...</p>
                <p class="text-center text-sm text-gray-500 dark:text-gray-400 mt-2">This may take a moment.</p>
            </div>
        `;

        const urlParams = new URLSearchParams(window.location.search);
        const priceType = urlParams.get('price_type') || 'local';

        let url = predictionResultsUrl;
        const params = new URLSearchParams();
        if (currentProvince) {
            params.append('province', currentProvince);
        }
        params.append('price_type', priceType);

        if (params.toString()) {
            url += `?${params.toString()}`;
        }

        fetch(url)
            .then(response => {
                if (!response.ok) {
                    return response.json().then(err => {
                        throw new Error(err.error || 'An unknown error occurred');
                    });
                }
                return response.json();
            })
            .then(data => {
                resultsContainer.innerHTML = `
                    <div class="p-4 bg-white dark:bg-gray-900 rounded-2xl shadow-md">
                        <div class="flex flex-wrap items-center justify-between gap-3 mb-2">
                            <!-- Title & Segmented Tabs on the left -->
                            <div class="flex items-center gap-3 sm:gap-4 flex-wrap">
                                <h2 class="text-lg sm:text-xl font-bold text-gray-800 dark:text-gray-100 tracking-tight">Prediction Results</h2>
                                <div class="flex items-center bg-gray-100/90 dark:bg-gray-800/90 p-1 rounded-xl border border-gray-200/60 dark:border-gray-700 shadow-inner">
                                    <button id="plot-tab-btn" type="button" class="px-3.5 py-1 text-xs font-semibold rounded-lg transition-all duration-150 bg-white dark:bg-gray-700 text-indigo-600 dark:text-indigo-300 shadow-sm cursor-pointer">
                                        Plot
                                    </button>
                                    <button id="table-tab-btn" type="button" class="px-3.5 py-1 text-xs font-medium rounded-lg transition-all duration-150 text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100 cursor-pointer">
                                        Table
                                    </button>
                                </div>
                            </div>

                            <!-- Province Selector on the right -->
                            <div class="flex items-center gap-2">
                                <button id="prev-province-btn" class="p-1.5 rounded-full bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-600 dark:text-gray-300 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer" title="Previous province">
                                    <svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
                                    </svg>
                                </button>
                                <div class="w-44 sm:w-48">
                                    <div class="relative">
                                        <label for="custom-province-select-button" class="block text-sm font-medium text-gray-700 dark:text-gray-300 sr-only">Province</label>
                                        <button id="custom-province-select-button" type="button" class="relative w-full cursor-pointer rounded-full bg-white dark:bg-gray-800 py-1.5 pl-3.5 pr-8 flex items-center justify-between shadow-sm border border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 sm:text-xs">
                                            <span id="selected-province-text" class="block truncate font-medium text-gray-700 dark:text-gray-200">All Provinces</span>
                                            <span class="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-2.5 text-gray-400">
                                                <svg class="h-4 w-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                                                    <path fill-rule="evenodd" d="M10 3a.75.75 0 01.55.24l3.25 3.5a.75.75 0 11-1.1 1.02L10 4.852 7.3 7.76a.75.75 0 01-1.1-1.02l3.25-3.5A.75.75 0 0110 3zm-3.75 9.75a.75.75 0 011.1 0L10 15.148l2.65-2.908a.75.75 0 011.1 1.02l-3.25 3.5a.75.75 0 01-1.1 0l-3.25-3.5a.75.75 0 010-1.02z" clip-rule="evenodd" />
                                                </svg>
                                            </span>
                                        </button>
                                        <div id="custom-province-dropdown" class="absolute z-30 mt-1.5 w-56 right-0 bg-white dark:bg-gray-800 shadow-xl rounded-xl border border-gray-200 dark:border-gray-700 p-1.5 text-xs focus:outline-none hidden">
                                            <div class="p-1 mb-1 border-b border-gray-100 dark:border-gray-700">
                                                <div class="relative flex items-center">
                                                    <input id="province-search-input" type="text" placeholder="Search province..." class="w-full pl-7 pr-2 py-1 text-xs bg-gray-50 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 rounded-lg focus:bg-white dark:focus:bg-gray-900 focus:outline-none focus:ring-1 focus:ring-indigo-500 focus:border-indigo-500 text-gray-800 dark:text-gray-100 placeholder-gray-400 dark:placeholder-gray-500" autocomplete="off" />
                                                    <svg class="h-3.5 w-3.5 text-gray-400 dark:text-gray-500 absolute left-2 pointer-events-none" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                                                    </svg>
                                                </div>
                                            </div>
                                            <div id="custom-province-options" class="max-h-52 overflow-y-auto space-y-0.5">
                                                <!-- Options will be injected here by JavaScript -->
                                            </div>
                                            <div id="province-no-results" class="py-3 text-center text-xs text-gray-400 dark:text-gray-500 hidden">
                                                No province found
                                            </div>
                                        </div>
                                    </div>
                                </div>
                                <button id="next-province-btn" class="p-1.5 rounded-full bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-600 dark:text-gray-300 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer" title="Next province">
                                    <svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" />
                                    </svg>
                                </button>
                            </div>
                        </div>

                        <!-- Output Container -->
                        <div id="prediction-output-container">
                            <div id="plot-container">
                                <div id="combined-plot-div" class="rounded-lg" style="height: 420px;"></div>
                            </div>
                            <div id="table-container" class="hidden">
                                <div id="table-summary" class="mb-4">
                                    <!-- Summary cards will be injected here -->
                                </div>
                                <div id="table-content-area" class="rounded-lg overflow-y-auto max-h-96 border border-gray-200 dark:border-gray-700">
                                    <!-- Table content loads here -->
                                </div>
                            </div>
                        </div>
                    </div>
                `;

                const customProvinceSelectButton = document.getElementById('custom-province-select-button');
                const selectedProvinceText = document.getElementById('selected-province-text');
                const customProvinceDropdown = document.getElementById('custom-province-dropdown');
                const customProvinceOptions = document.getElementById('custom-province-options');
                const provinceSearchInput = document.getElementById('province-search-input');
                const provinceNoResults = document.getElementById('province-no-results');
                plotTabBtn = document.getElementById('plot-tab-btn');
                tableTabBtn = document.getElementById('table-tab-btn');
                plotContainer = document.getElementById('plot-container');
                tableContainer = document.getElementById('table-container');
                const prevProvinceBtn = document.getElementById('prev-province-btn');
                const nextProvinceBtn = document.getElementById('next-province-btn');
                tableHasBeenLoaded = false;

                // Handle province navigation
                prevProvinceBtn.disabled = !data.prev_province;
                nextProvinceBtn.disabled = !data.next_province;

                prevProvinceBtn.onclick = () => {
                    if (data.prev_province) {
                        currentProvince = data.prev_province;
                        fetchAndRenderResults();
                    }
                };

                nextProvinceBtn.onclick = () => {
                    if (data.next_province) {
                        currentProvince = data.next_province;
                        fetchAndRenderResults();
                    }
                };

                // --- Start of logic to update metrics ---
                const rmseValueElement = document.getElementById('rmse-value');
                const mapeValueElement = document.getElementById('mape-value');

                if (rmseValueElement && mapeValueElement) {
                    let metrics;
                    if (data.selected_province && data.selected_province !== "All") {
                        metrics = data.evaluation_metrics.by_province[data.selected_province];
                    } else {
                        metrics = data.evaluation_metrics.overall;
                    }

                    const rmse = metrics ? `Rp ${metrics.RMSE.toFixed(2)}` : 'N/A';
                    const mape = metrics ? `${metrics.MAPE.toFixed(2)}%` : 'N/A';

                    rmseValueElement.textContent = rmse;
                    mapeValueElement.textContent = mape;
                }
                // --- End of metrics logic ---

                // --- Start of plot and latest prediction logic ---
                const combinedPlotDiv = document.getElementById('combined-plot-div');
                if (data.combined_plot_data && combinedPlotDiv) {
                    if (!data.combined_plot_data.layout) {
                        data.combined_plot_data.layout = {};
                    }
                    if (!data.combined_plot_data.layout.yaxis) {
                        data.combined_plot_data.layout.yaxis = {};
                    }
                    if (!data.combined_plot_data.layout.title) {
                        data.combined_plot_data.layout.title = {};
                    }
                    data.combined_plot_data.layout.title.x = 0.5;
                    data.combined_plot_data.layout.title.y = 0.98;
                    data.combined_plot_data.layout.title.xanchor = 'center';
                    data.combined_plot_data.layout.title.yanchor = 'top';
                    data.combined_plot_data.layout.title.font = {
                        size: 14,
                        color: '#374151'
                    };

                    data.combined_plot_data.layout.legend = {
                        orientation: 'h',
                        x: 1.0,
                        y: 0.98,
                        xanchor: 'right',
                        yanchor: 'top',
                        bgcolor: 'rgba(255, 255, 255, 0)'
                    };
                    data.combined_plot_data.layout.margin = { t: 30, l: 60, r: 20, b: 40 };
                    data.combined_plot_data.layout.yaxis.title = {
                        text: 'Price',
                        standoff: 18
                    };
                    data.combined_plot_data.layout.yaxis.tickformat = '.0f';
                    data.combined_plot_data.layout.yaxis.hoverformat = '.0f';

                    Plotly.newPlot(combinedPlotDiv, data.combined_plot_data.data, data.combined_plot_data.layout, {
                        responsive: true
                    });
                    if (window.applyPlotlyTheme) window.applyPlotlyTheme(combinedPlotDiv);

                    // Extract and display latest prediction info
                    const latestPredictionDateElement = document.getElementById('latest-prediction-date');
                    const latestPredictionPriceElement = document.getElementById('latest-prediction-price');
                    const latestPredictionProvinceElement = document.getElementById('latest-prediction-province');
                    const latestPredictionDeltaElement = document.getElementById('latest-prediction-delta');
                    const latestPredictionDeltaTooltipElement = document.getElementById('latest-prediction-delta-tooltip');

                    if (latestPredictionProvinceElement) {
                        const displayProvince = data.selected_province === "All" ? "All Provinces" : data.selected_province;
                        latestPredictionProvinceElement.textContent = `${displayProvince}`;
                    }

                    if (latestPredictionPriceElement && data.combined_plot_data.data.length > 0) {
                        const forecastTraces = data.combined_plot_data.data.filter(trace => trace.name && trace.name.includes('Forecast'));
                        if (forecastTraces.length > 0) {
                            const lastForecastTrace = forecastTraces[forecastTraces.length - 1];
                            const lastDate = lastForecastTrace.x[lastForecastTrace.x.length - 1];
                            const lastPrice = lastForecastTrace.y[lastForecastTrace.y.length - 1];

                            if (lastDate && lastPrice !== undefined) {
                                const formattedPrice = lastPrice.toLocaleString('en-US', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0, maximumFractionDigits: 0 });
                                
                                let formattedDate = data.latest_predicted_date;
                                if (!formattedDate) {
                                    const dateObj = new Date(lastDate);
                                    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
                                    formattedDate = `${dateObj.getDate()} ${months[dateObj.getMonth()]} ${dateObj.getFullYear()}`;
                                }

                                if (latestPredictionDateElement) latestPredictionDateElement.textContent = formattedDate;
                                latestPredictionPriceElement.textContent = formattedPrice;
                            } else {
                                if (latestPredictionDateElement) latestPredictionDateElement.textContent = 'N/A';
                                latestPredictionPriceElement.textContent = 'N/A';
                            }
                        } else {
                            if (latestPredictionDateElement) latestPredictionDateElement.textContent = 'N/A';
                            latestPredictionPriceElement.textContent = 'N/A';
                        }
                    }

                    // Render delta badge (slate palette with arrow only) and tooltip
                    if (latestPredictionDeltaElement) {
                        if (data.price_delta_percent !== undefined && data.price_delta_percent !== null) {
                            const delta = data.price_delta_percent;
                            const absDelta = Math.abs(delta).toFixed(1);
                            const arrow = delta < 0 ? '▼' : (delta > 0 ? '▲' : '•');
                            latestPredictionDeltaElement.textContent = `${arrow} ${absDelta}%`;
                            latestPredictionDeltaElement.className = "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 cursor-pointer";
                            
                            if (latestPredictionDeltaTooltipElement) {
                                const lastDate = data.last_observed_date || 'last actual price';
                                latestPredictionDeltaTooltipElement.textContent = `Compared from last actual price (${lastDate})`;
                            }
                        } else {
                            latestPredictionDeltaElement.textContent = "N/A";
                            latestPredictionDeltaElement.className = "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 border border-slate-200 dark:border-slate-700";
                            if (latestPredictionDeltaTooltipElement) {
                                latestPredictionDeltaTooltipElement.textContent = "No comparison available";
                            }
                        }
                    }
                }

                // Function to render filtered options
                function renderProvinceOptions(filterText = '') {
                    customProvinceOptions.innerHTML = '';
                    const lowerFilter = filterText.toLowerCase().trim();
                    let matchCount = 0;

                    data.provinces.forEach(province => {
                        const displayName = province === "All" ? "All Provinces" : province;
                        if (lowerFilter && !displayName.toLowerCase().includes(lowerFilter)) {
                            return;
                        }
                        matchCount++;

                        const optionDiv = document.createElement('div');
                        optionDiv.dataset.value = province;
                        optionDiv.textContent = displayName;
                        optionDiv.classList.add(
                            'text-gray-800', 'dark:text-gray-200', 'relative', 'cursor-pointer', 'select-none', 
                            'py-1.5', 'px-3', 'rounded-lg', 'hover:bg-indigo-50', 'dark:hover:bg-indigo-950', 'hover:text-indigo-600', 'dark:hover:text-indigo-300', 
                            'transition-colors', 'text-xs'
                        );
                        if (province === (data.selected_province || currentProvince)) {
                            optionDiv.classList.add('bg-indigo-50', 'dark:bg-indigo-950', 'font-semibold', 'text-indigo-600', 'dark:text-indigo-300');
                        }

                        // Add click listener for selection
                        optionDiv.addEventListener('click', () => {
                            selectedProvinceText.textContent = displayName;
                            currentProvince = province;
                            customProvinceDropdown.classList.add('hidden');
                            if (provinceSearchInput) provinceSearchInput.value = '';
                            fetchAndRenderResults();
                            tableHasBeenLoaded = false;
                        });

                        customProvinceOptions.appendChild(optionDiv);
                    });

                    if (provinceNoResults) {
                        if (matchCount === 0) {
                            provinceNoResults.classList.remove('hidden');
                        } else {
                            provinceNoResults.classList.add('hidden');
                        }
                    }
                }

                renderProvinceOptions();

                // Set initial selected value text
                selectedProvinceText.textContent = data.selected_province === "All" ? "All Provinces" : data.selected_province;

                // Search input event listeners
                if (provinceSearchInput) {
                    provinceSearchInput.addEventListener('input', (e) => {
                        renderProvinceOptions(e.target.value);
                    });
                    provinceSearchInput.addEventListener('click', (e) => {
                        e.stopPropagation();
                    });
                    provinceSearchInput.addEventListener('keydown', (e) => {
                        e.stopPropagation();
                    });
                }

                // Toggle dropdown visibility
                customProvinceSelectButton.addEventListener('click', (event) => {
                    event.stopPropagation();
                    const isHidden = customProvinceDropdown.classList.toggle('hidden');
                    if (!isHidden && provinceSearchInput) {
                        provinceSearchInput.value = '';
                        renderProvinceOptions('');
                        setTimeout(() => provinceSearchInput.focus(), 50);
                    }
                });

                // Close dropdown when clicking outside
                document.addEventListener('click', (event) => {
                    const dropdownContainer = customProvinceSelectButton.closest('.relative');
                    if (dropdownContainer && !dropdownContainer.contains(event.target)) {
                        customProvinceDropdown.classList.add('hidden');
                    }
                });

                plotTabBtn.addEventListener('click', () => {
                    switchTab('plot');
                });

                tableTabBtn.addEventListener('click', () => {
                    switchTab('table');
                });

                // After rendering, ensure the correct tab is displayed
                switchTab(activeTab);
            })
            .catch(error => {
                resultsContainer.innerHTML = `
                    <div class="p-4 bg-white dark:bg-gray-900 rounded-2xl shadow-md text-center">
                        <h2 class="text-xl font-semibold mb-2">No Results Yet</h2>
                        <p class="text-gray-500 dark:text-gray-400">The model has not been trained yet</p>
                    </div>
                `;
                const latestPredictionPriceElement = document.getElementById('latest-prediction-price');
                const latestPredictionDateElement = document.getElementById('latest-prediction-date');
                const latestPredictionDeltaElement = document.getElementById('latest-prediction-delta');
                if (latestPredictionPriceElement) latestPredictionPriceElement.textContent = 'N/A';
                if (latestPredictionDateElement) latestPredictionDateElement.textContent = 'No forecast available';
                if (latestPredictionDeltaElement) {
                    latestPredictionDeltaElement.innerHTML = `<span>N/A</span>`;
                    latestPredictionDeltaElement.className = "inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-gray-50 dark:bg-gray-800 text-gray-400 dark:text-gray-500 border border-gray-200 dark:border-gray-700";
                }
                console.warn('Could not fetch results:', error.message);
            });
    }

    function fetchAndRenderTable() {
        const tableContentArea = document.getElementById('table-content-area');
        tableContentArea.innerHTML = `<div class="flex flex-col items-center justify-center p-4 h-full"><svg class="animate-spin h-6 w-6 text-indigo-600 mb-2" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg><p class="text-center text-gray-700 dark:text-gray-300">Loading table data...</p></div>`;
        const urlParams = new URLSearchParams(window.location.search);
        const priceType = urlParams.get('price_type') || 'local';

        let url = predictionTableUrl;
        const params = new URLSearchParams();
        if (currentProvince) {
            params.append('province', currentProvince);
        }
        params.append('price_type', priceType);

        if (params.toString()) {
            url += `?${params.toString()}`;
        }

        fetch(url)
            .then(response => {
                if (!response.ok) {
                    return response.json().then(err => {
                        throw new Error(err.error || 'An unknown error occurred');
                    });
                }
                return response.json();
            })
            .then(data => {
                const tableSummary = document.getElementById('table-summary');
                if (tableSummary) {
                    tableSummary.innerHTML = `
                        <div class="bg-white dark:bg-gray-900 rounded-lg border border-gray-200 dark:border-gray-700 mb-4 shadow-sm overflow-hidden">
                            <div class="flex flex-col sm:flex-row divide-y sm:divide-y-0 sm:divide-x divide-gray-200 dark:divide-gray-700">
                                <div class="flex-1 p-3 flex items-center justify-center">
                                    <div class="flex items-center space-x-3">
                                        <div class="flex-shrink-0 flex items-center justify-center w-10 h-10 rounded-full bg-emerald-50 dark:bg-emerald-950 text-emerald-500 dark:text-emerald-300">
                                            <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6"></path></svg>
                                        </div>
                                        <div class="text-left">
                                            <p class="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide">Highest Prediction</p>
                                            <p class="text-lg font-bold text-gray-900 dark:text-gray-100 leading-tight">${data.highest_prediction !== null ? data.highest_prediction : 'N/A'}</p>
                                        </div>
                                    </div>
                                </div>
                                <div class="flex-1 p-3 flex items-center justify-center">
                                    <div class="flex items-center space-x-3">
                                        <div class="flex-shrink-0 flex items-center justify-center w-10 h-10 rounded-full bg-rose-50 dark:bg-rose-950 text-rose-500 dark:text-rose-300">
                                            <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 17h8m0 0V9m0 8l-8-8-4 4-6-6"></path></svg>
                                        </div>
                                        <div class="text-left">
                                            <p class="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide">Lowest Prediction</p>
                                            <p class="text-lg font-bold text-gray-900 dark:text-gray-100 leading-tight">${data.lowest_prediction !== null ? data.lowest_prediction : 'N/A'}</p>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    `;
                }
                tableContentArea.innerHTML = data.forecast_table;
            })
            .catch(error => {
                tableContentArea.innerHTML = `<p class="text-center text-red-500 p-4">Error: ${error.message}</p>`;
                console.warn('Could not fetch table:', error.message);
            });
    }

    fetchAndRenderResults(); // Initial load
});
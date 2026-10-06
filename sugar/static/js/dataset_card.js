document.addEventListener('DOMContentLoaded', function () {
    // --- Dataset Collapsible Toggle ---
    const datasetToggleBtn = document.getElementById('dataset-toggle-btn');
    const datasetContent = document.getElementById('dataset-content');
    const datasetChevron = document.getElementById('dataset-chevron');

    if (datasetToggleBtn && datasetContent) {
        datasetToggleBtn.addEventListener('click', function () {
            const isHidden = datasetContent.classList.toggle('hidden');
            if (datasetChevron) {
                if (isHidden) {
                    datasetChevron.classList.remove('rotate-180');
                } else {
                    datasetChevron.classList.add('rotate-180');
                }
            }
        });
    }

    // --- Training Logic ---
    const trainButton = document.getElementById('train-all-btn');
    const confirmTrainBtn = document.getElementById('confirm-train-btn');

    if (confirmTrainBtn && trainButton) {
        const trainingUrl = trainButton.dataset.trainingUrl;
        const csrfToken = trainButton.dataset.csrfToken;
        const priceType = trainButton.dataset.priceType;

        confirmTrainBtn.addEventListener('click', function () {
            const originalContent = trainButton.innerHTML;
            trainButton.disabled = true;
            trainButton.innerHTML = `<svg class="animate-spin h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>`;

            fetch(trainingUrl, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRFToken': csrfToken
                },
                body: JSON.stringify({ price_type: priceType })
            })
                .then(response => {
                    if (response.status === 409) {
                        return response.json().then(err => {
                            throw new Error(err.error || 'A training task is already in progress.');
                        });
                    }
                    if (!response.ok) {
                        return response.json().then(err => {
                            throw new Error(err.error || 'Unknown server error.');
                        });
                    }
                    return response.json();
                })
                .then(data => {
                    window.showNotification('Model training has started. Reload the page later to see the changes.');

                })
                .catch(error => {
                    console.error('Error starting training:', error.message);
                    window.showNotification('Failed to start training: ' + error.message, 'error');
                    trainButton.disabled = false;
                    trainButton.innerHTML = originalContent;
                });
        });
    }

    // --- Delete Logic ---
    const deleteConfirmationModal = document.getElementById('delete-confirmation-modal');
    const confirmDeleteBtn = document.getElementById('confirm-delete-btn');
    const deleteFilenameSpan = document.getElementById('delete-filename');
    let fileIdToDelete = null;

    document.querySelectorAll('.delete-file-btn').forEach(button => {
        button.addEventListener('click', function () {
            fileIdToDelete = this.dataset.fileid;
            if (deleteFilenameSpan) {
                deleteFilenameSpan.textContent = this.dataset.filename;
            }
        });
    });

    if (confirmDeleteBtn) {
        confirmDeleteBtn.addEventListener('click', function () {
            if (fileIdToDelete) {
                const csrfToken = this.dataset.csrfToken;
                const urlParams = new URLSearchParams(window.location.search);
                const priceType = urlParams.get('price_type') || 'local';

                const form = document.createElement('form');
                form.method = 'POST';
                form.action = `/delete/${fileIdToDelete}/`;
                form.innerHTML = `
                    <input type="hidden" name="csrfmiddlewaretoken" value="${csrfToken}">
                    <input type="hidden" name="price_type" value="${priceType}">
                `;
                document.body.appendChild(form);
                form.submit();
            }
            if (deleteConfirmationModal) {
                deleteConfirmationModal.classList.add('hidden');
            }
        });
    }

    // --- Download Notification Logic ---
    document.querySelectorAll('.download-file-btn').forEach(button => {
        button.addEventListener('click', function (event) {
            event.preventDefault();
            const downloadUrl = this.href;

            if (window.showNotification) {
                window.showNotification('Download started...');
            }

            // Proceed with the download
            window.location.href = downloadUrl;
        });
    });

    // --- Drag & Drop / Direct File Upload Logic ---
    const fileInput = document.getElementById('dataset-file-input');
    const uploadForm = document.getElementById('dataset-upload-form');
    const uploadBtn = document.getElementById('dataset-upload-btn');
    const cardContainer = document.getElementById('dataset-card-container');
    const dragOverlay = document.getElementById('dataset-drag-overlay');

    function submitDatasetFile(file) {
        if (!file) return;

        // Validate extension
        const validExtensions = ['.xls', '.xlsx'];
        const fileName = file.name.toLowerCase();
        const isValid = validExtensions.some(ext => fileName.endsWith(ext));

        if (!isValid) {
            if (window.showNotification) {
                window.showNotification('Please upload a valid Excel file (.xls or .xlsx).', 'error');
            } else {
                alert('Please upload a valid Excel file (.xls or .xlsx).');
            }
            if (fileInput) fileInput.value = '';
            return;
        }

        if (window.showNotification) {
            window.showNotification(`Uploading ${file.name}...`);
        }

        // Ensure current price_type is set in form
        const hiddenPriceType = document.getElementById('hidden-price-type');
        if (hiddenPriceType) {
            const urlParams = new URLSearchParams(window.location.search);
            hiddenPriceType.value = urlParams.get('price_type') || 'local';
        }

        uploadForm.submit();
    }

    if (fileInput && uploadForm) {
        // Handle native file selection via click
        fileInput.addEventListener('change', function () {
            if (this.files && this.files.length > 0) {
                submitDatasetFile(this.files[0]);
            }
        });

        // Drag & Drop events on the card and button
        if (cardContainer) {
            let dragCounter = 0;

            function preventDefaults(e) {
                e.preventDefault();
                e.stopPropagation();
            }

            ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
                cardContainer.addEventListener(eventName, preventDefaults, false);
                document.body.addEventListener(eventName, preventDefaults, false);
            });

            cardContainer.addEventListener('dragenter', function () {
                dragCounter++;
                if (dragOverlay) {
                    dragOverlay.classList.remove('hidden');
                    dragOverlay.classList.add('flex');
                }
                if (uploadBtn) {
                    uploadBtn.classList.add('ring-4', 'ring-indigo-300', 'scale-110');
                }
            });

            cardContainer.addEventListener('dragleave', function () {
                dragCounter--;
                if (dragCounter <= 0) {
                    dragCounter = 0;
                    if (dragOverlay) {
                        dragOverlay.classList.add('hidden');
                        dragOverlay.classList.remove('flex');
                    }
                    if (uploadBtn) {
                        uploadBtn.classList.remove('ring-4', 'ring-indigo-300', 'scale-110');
                    }
                }
            });

            cardContainer.addEventListener('drop', function (e) {
                dragCounter = 0;
                if (dragOverlay) {
                    dragOverlay.classList.add('hidden');
                    dragOverlay.classList.remove('flex');
                }
                if (uploadBtn) {
                    uploadBtn.classList.remove('ring-4', 'ring-indigo-300', 'scale-110');
                }

                const dt = e.dataTransfer;
                if (dt && dt.files && dt.files.length > 0) {
                    fileInput.files = dt.files;
                    submitDatasetFile(dt.files[0]);
                }
            });
        }
    }
});

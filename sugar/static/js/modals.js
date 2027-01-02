function showNotification(message, status = 'success') {
    let container = document.getElementById('notification-container');
    if (!container) {
        container = document.createElement('div');
        container.id = 'notification-container';
        container.className = 'fixed top-5 right-5 z-50 flex flex-col gap-2.5 max-w-sm w-full pointer-events-none px-4 sm:px-0';
        document.body.appendChild(container);
    }

    const toast = document.createElement('div');
    toast.className = 'pointer-events-auto bg-white/95 dark:bg-gray-800/95 backdrop-blur-md rounded-2xl p-3.5 sm:p-4 shadow-xl border border-gray-100/90 dark:border-gray-700 flex items-start gap-3 transform transition-all duration-300 ease-out translate-x-10 opacity-0 scale-95';

    // Status config: icon, badge colors, title
    let iconSvg, badgeClass, titleText;
    if (status === 'error') {
        badgeClass = 'bg-red-50 dark:bg-red-950/60 text-red-600 dark:text-red-300 border border-red-100 dark:border-red-900';
        titleText = 'Error';
        iconSvg = `<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>`;
    } else if (status === 'warning') {
        badgeClass = 'bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-300 border border-amber-100 dark:border-amber-900';
        titleText = 'Warning';
        iconSvg = `<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>`;
    } else if (status === 'info') {
        badgeClass = 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-300 border border-indigo-100 dark:border-indigo-900';
        titleText = 'Info';
        iconSvg = `<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>`;
    } else {
        // Default: success
        badgeClass = 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-300 border border-emerald-100 dark:border-emerald-900';
        titleText = 'Success';
        iconSvg = `<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"/></svg>`;
    }

    toast.innerHTML = `
        <div class="p-1.5 rounded-full ${badgeClass} flex-shrink-0 mt-0.5">
            ${iconSvg}
        </div>
        <div class="flex-1 min-w-0">
            <p class="text-[11px] font-bold uppercase tracking-wider text-gray-400 dark:text-gray-400">${titleText}</p>
            <p class="text-sm font-semibold text-gray-800 dark:text-gray-100 leading-snug break-words mt-0.5">${message}</p>
        </div>
        <button type="button" class="close-toast-btn text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 p-1 rounded-full transition-colors flex-shrink-0 -mr-1 -mt-1 cursor-pointer" aria-label="Close notification">
            <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/>
            </svg>
        </button>
    `;

    container.appendChild(toast);

    // Animation in
    requestAnimationFrame(() => {
        toast.classList.remove('translate-x-10', 'opacity-0', 'scale-95');
        toast.classList.add('translate-x-0', 'opacity-100', 'scale-100');
    });

    const closeToast = () => {
        toast.classList.remove('translate-x-0', 'opacity-100', 'scale-100');
        toast.classList.add('translate-x-10', 'opacity-0', 'scale-95');
        toast.addEventListener('transitionend', () => {
            toast.remove();
            if (container && container.children.length === 0) {
                container.remove();
            }
        }, { once: true });
    };

    // Auto close after 5s
    const autoCloseTimeout = setTimeout(closeToast, 5000);

    // Manual close on click
    const closeBtn = toast.querySelector('.close-toast-btn');
    if (closeBtn) {
        closeBtn.addEventListener('click', () => {
            clearTimeout(autoCloseTimeout);
            closeToast();
        });
    }
}

document.addEventListener('DOMContentLoaded', () => {
    // Show a toast when redirected with ?status=...&message=..., then strip
    // those parameters from the URL.
    const urlParams = new URLSearchParams(window.location.search);
    const status = urlParams.get('status');
    const message = urlParams.get('message');
    if (status && message && window.showNotification) {
        window.showNotification(message, status);
        urlParams.delete('status');
        urlParams.delete('message');
        const newUrl = window.location.pathname + (urlParams.toString() ? '?' + urlParams.toString() : '');
        history.replaceState(null, '', newUrl);
    }

    // Function to show a modal
    const showModal = (modal) => {
        if (modal) {
            modal.classList.remove('hidden');
            const autofocusInput = modal.querySelector('input:not([type="hidden"]), button:not([data-modal-hide])');
            if (autofocusInput) {
                setTimeout(() => autofocusInput.focus(), 50);
            }
        }
    };

    // Function to hide a modal
    const hideModal = (modal) => {
        if (modal) {
            modal.classList.add('hidden');
        }
    };

    // Add event listeners to all modal open triggers
    document.querySelectorAll('[data-modal-show]').forEach(trigger => {
        trigger.addEventListener('click', () => {
            const modal = document.getElementById(trigger.dataset.modalShow);
            showModal(modal);
        });
    });

    // Add event listeners to all modal hide triggers
    document.querySelectorAll('[data-modal-hide]').forEach(trigger => {
        trigger.addEventListener('click', () => {
            const modal = document.getElementById(trigger.dataset.modalHide);
            hideModal(modal);
        });
    });

    // Add event listeners for clicks on modal overlays to close them
    document.querySelectorAll('.modal-overlay').forEach(overlay => {
        overlay.addEventListener('click', (event) => {
            // Make sure the click is on the overlay itself, not on a child element (the modal content)
            if (event.target === overlay) {
                const modal = overlay.closest('[role="dialog"]');
                hideModal(modal);
            }
        });
    });

    // Close open modal on Escape key press
    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') {
            document.querySelectorAll('[role="dialog"]:not(.hidden)').forEach(modal => {
                hideModal(modal);
            });
        }
    });

    // Login modal form submission via AJAX
    const loginForm = document.getElementById('login-modal-form');
    if (loginForm) {
        loginForm.addEventListener('submit', async (e) => {
            e.preventDefault();

            const submitBtn = document.getElementById('login-modal-submit-btn');
            const errorDiv = document.getElementById('login-modal-error');
            const originalBtnHtml = submitBtn ? submitBtn.innerHTML : 'Sign In';

            if (errorDiv) {
                errorDiv.classList.add('hidden');
                errorDiv.textContent = '';
            }

            if (submitBtn) {
                submitBtn.disabled = true;
                submitBtn.innerHTML = `
                    <svg class="animate-spin -ml-1 mr-2 h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                        <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                        <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"></path>
                    </svg>
                    Signing In...
                `;
            }

            try {
                const formData = new FormData(loginForm);
                const response = await fetch(loginForm.action || '/login/', {
                    method: 'POST',
                    body: formData,
                    headers: {
                        'X-Requested-With': 'XMLHttpRequest'
                    }
                });

                const data = await response.json();

                if (response.ok && data.success) {
                    window.location.href = data.redirect_url || '/dashboard/';
                } else {
                    const errorMessage = data.error || 'Invalid username or password.';
                    if (errorDiv) {
                        errorDiv.textContent = errorMessage;
                        errorDiv.classList.remove('hidden');
                    } else if (window.showNotification) {
                        window.showNotification(errorMessage, 'error');
                    }
                }
            } catch (err) {
                const fallbackMsg = 'An unexpected network error occurred. Please try again.';
                if (errorDiv) {
                    errorDiv.textContent = fallbackMsg;
                    errorDiv.classList.remove('hidden');
                } else if (window.showNotification) {
                    window.showNotification(fallbackMsg, 'error');
                }
            } finally {
                if (submitBtn) {
                    submitBtn.disabled = false;
                    submitBtn.innerHTML = originalBtnHtml;
                }
            }
        });
    }
});

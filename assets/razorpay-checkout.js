class RazorpayCheckout {
    #apiKey = null;
    #checkoutType = null;

    constructor(form, orderHandler, response, paymentLoader) {
        this.form = form;
        this.orderHandler = orderHandler;
        this.data = response;
        this.paymentLoader = paymentLoader;
        this.$t = this.translate.bind(this);
        this.submitButton = window.fluentcart_checkout_vars?.submit_button;
        this.#apiKey = response?.payment_args?.api_key;
        this.#checkoutType = response?.payment_args?.checkout_type || 'modal';
    }

    init() {
        this.paymentLoader.enableCheckoutButton(this.translate(this.submitButton.text));
        const razorpayContainer = document.querySelector('.fluent-cart-checkout_embed_payment_container_razorpay');
        const hasCustomContent = razorpayContainer && razorpayContainer.dataset.hasCustomContent === 'true';
        if (razorpayContainer && !hasCustomContent) {
            razorpayContainer.innerHTML = '';
            this.renderPaymentInfo();
        }

        this.#apiKey = this.data?.payment_args?.api_key;

        window.addEventListener("fluent_cart_payment_next_action_razorpay", async(e) => {
            const remoteResponse = e.detail?.response;
            const checkoutType = remoteResponse?.payment_args?.checkout_type;

            if (checkoutType === 'modal') {
                this.handleModalCheckout(remoteResponse);
            } else if (checkoutType === 'hosted') {
                this.handleHostedCheckout(remoteResponse);
            }
        });
    }

    translate(string) {
        const translations = window.fct_razorpay_data?.translations || {};
        return translations[string] || string;
    }

    getPaymentMethodIcons() {
        return {
            cards: `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="1" y="4" width="22" height="16" rx="2" ry="2"></rect><line x1="1" y1="10" x2="23" y2="10"></line></svg>`,
            upi: `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2L2 7l10 5 10-5-10-5z"></path><path d="M2 17l10 5 10-5"></path><path d="M2 12l10 5 10-5"></path></svg>`,
            netbanking: `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21h18"></path><path d="M3 10h18"></path><path d="M5 6l7-3 7 3"></path><path d="M4 10v11"></path><path d="M20 10v11"></path><path d="M8 14v3"></path><path d="M12 14v3"></path><path d="M16 14v3"></path></svg>`,
            wallets: `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12V7H5a2 2 0 0 1 0-4h14v4"></path><path d="M3 5v14a2 2 0 0 0 2 2h16v-5"></path><path d="M18 12a2 2 0 0 0 0 4h4v-4Z"></path></svg>`,
            emi: `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="16" rx="2"></rect><path d="M6 8h.01"></path><path d="M10 8h.01"></path><path d="M14 8h.01"></path><path d="M18 8h.01"></path><path d="M8 12h.01"></path><path d="M12 12h.01"></path><path d="M16 12h.01"></path><path d="M7 16h10"></path></svg>`
        };
    }

    renderPaymentInfo() {
        let container = document.querySelector('.fluent-cart-checkout_embed_payment_container_razorpay');
        if (!container) {
            return;
        }

        const config = window.fct_razorpay_data?.display_config || {};
        const showLabels = config.show_labels !== false; // Default to true
        const icons = this.getPaymentMethodIcons();

        const paymentMethods = [
            { key: 'cards', icon: icons.cards, label: this.$t('Cards') },
            { key: 'upi', icon: icons.upi, label: this.$t('UPI') },
            { key: 'netbanking', icon: icons.netbanking, label: this.$t('Net Banking') },
            { key: 'wallets', icon: icons.wallets, label: this.$t('Wallets') },
            { key: 'emi', icon: icons.emi, label: this.$t('EMI') }
        ];

        let html = '<div class="fct-razorpay-info">';
        
        // Simple header
        html += '<div class="fct-razorpay-header">';
        html += '<p class="fct-razorpay-subheading">' + this.$t('Available payment methods') + '</p>';
        html += '</div>';
        
        // Payment methods with icons
        html += '<div class="fct-razorpay-methods">';
        paymentMethods.forEach(method => {
            html += '<div class="fct-razorpay-method" title="' + method.label + '">';
            html += '<span class="fct-method-icon">' + method.icon + '</span>';
            if (showLabels) {
                html += '<span class="fct-method-name">' + method.label + '</span>';
            }
            html += '</div>';
        });
        html += '</div>';
        
        html += '</div>';
        
        // Add CSS styles
        html += `<style>
            .fct-razorpay-info {
                padding: 20px;
                border: 1px solid #e0e0e0;
                border-radius: 8px;
                background: #f9f9f9;
                margin-bottom: 20px;
            }
            
            .fct-razorpay-header {
                text-align: center;
                margin-bottom: 16px;
            }
            
            .fct-razorpay-heading {
                margin: 0 0 4px 0;
                font-size: 18px;
                font-weight: 600;
                color: #3399cc;
            }
            
            .fct-razorpay-subheading {
                margin: 0;
                font-size: 12px;
                color: #999;
                font-weight: 400;
            }
            
            .fct-razorpay-methods {
                display: flex;
                flex-wrap: wrap;
                justify-content: center;
                gap: 12px;
            }
            
            .fct-razorpay-method {
                display: flex;
                flex-direction: column;
                align-items: center;
                justify-content: center;
                padding: 12px 16px;
                background: white;
                border: 1px solid #ddd;
                border-radius: 8px;
                transition: all 0.2s ease;
                min-width: 70px;
            }
            
            .fct-razorpay-method:hover {
                border-color: #3399cc;
                box-shadow: 0 2px 8px rgba(51, 153, 204, 0.15);
            }
            
            .fct-method-icon {
                display: flex;
                align-items: center;
                justify-content: center;
                color: #3399cc;
                margin-bottom: 6px;
            }
            
            .fct-method-icon svg {
                width: 28px;
                height: 28px;
            }
            
            .fct-method-name {
                font-size: 11px;
                font-weight: 500;
                color: #555;
                text-align: center;
            }
            
            /* Icons only mode (no labels) */
            .fct-razorpay-method:not(:has(.fct-method-name)) {
                padding: 10px 14px;
                min-width: auto;
            }
            
            .fct-razorpay-method:not(:has(.fct-method-name)) .fct-method-icon {
                margin-bottom: 0;
            }
            
            @media (max-width: 768px) {
                .fct-razorpay-info {
                    padding: 16px;
                }
                
                .fct-razorpay-methods {
                    gap: 8px;
                }
                
                .fct-razorpay-method {
                    padding: 10px 12px;
                    min-width: 60px;
                }
                
                .fct-method-icon svg {
                    width: 24px;
                    height: 24px;
                }
                
                .fct-method-name {
                    font-size: 10px;
                }
            }
        </style>`;

        container.innerHTML = html;
    }

    async handleModalCheckout(remoteResponse) {
        const modalData = remoteResponse?.payment_args?.modal_data;
        const transactionHash = remoteResponse?.payment_args?.transaction_hash;
        const isSubscription = remoteResponse?.payment_args?.is_subscription || modalData?.subscription_id != null;

        // For subscriptions, we need subscription_id; for one-time, we need order_id
        if (!modalData || (!modalData.order_id && !modalData.subscription_id)) {
            this.handleRazorpayError(new Error('Invalid modal data'));
            return;
        }

        try {
            await this.loadRazorpayScript();
        } catch (error) {
            console.error('Razorpay script failed to load:', error);
            this.handleRazorpayError(error);
            return;
        }

        try {
            // Build options based on payment type
            const options = {
                key: modalData.api_key,
                name: modalData.name,
                description: modalData.description,
                prefill: modalData.prefill,
                theme: modalData.theme,
                handler: (response) => {
                    this.handlePaymentSuccess(response, transactionHash, isSubscription);
                },
                modal: {
                    escape: true,
                    ondismiss: () => {
                        this.handlePaymentCancel();
                    }
                }
            };

            // KEY DIFFERENCE: subscription uses subscription_id, no amount/order_id
            if (isSubscription) {
                options.subscription_id = modalData.subscription_id;
                // Amount is NOT passed for subscriptions - Razorpay calculates from subscription
            } else {
                options.order_id = modalData.order_id;
                options.amount = modalData.amount;
                options.currency = modalData.currency;
                options.timeout = modalData.timeout;
            }

            const rzp = new Razorpay(options);
            rzp.open();

        } catch (error) {
            console.error('Error opening Razorpay modal:', error);
            this.handleRazorpayError(error);
        }
    }

    handleHostedCheckout(remoteResponse) {
        const checkoutUrl = remoteResponse?.payment_args?.checkout_url;

        if (!checkoutUrl) {
            this.handleRazorpayError(new Error('Invalid checkout URL'));
            return;
        }

        this.paymentLoader?.changeLoaderStatus(this.$t('Redirecting to Razorpay...'));
        
        setTimeout(() => {
            window.location.href = checkoutUrl;
        }, 500);
    }

    loadRazorpayScript() {
        return new Promise((resolve, reject) => {
            if (typeof Razorpay !== 'undefined') {
                resolve();
                return;
            }

            const script = document.createElement('script');
            script.src = 'https://checkout.razorpay.com/v1/checkout.js';
            script.onload = () => {
                resolve();
            };
            script.onerror = () => {
                reject(new Error('Failed to load Razorpay script'));
            };

            document.head.appendChild(script);
        });
    }

    handlePaymentSuccess(response, transactionHash, isSubscription = false) {
        const paymentId = response.razorpay_payment_id;

        if (!paymentId) {
            this.handleRazorpayError(new Error('Payment ID not found'));
            return;
        }

        this.paymentLoader?.changeLoaderStatus(this.$t('Verifying payment...'));

        // Build confirmation params
        const paramsObj = {
            action: 'fluent_cart_razorpay_confirm_payment',
            razorpay_payment_id: paymentId,
            razorpay_signature: response.razorpay_signature || '',
            transaction_hash: transactionHash,
            _nonce: window.fct_razorpay_data?.confirm_nonce || ''
        };

        // Include subscription-specific or order-specific data
        if (isSubscription) {
            paramsObj.razorpay_subscription_id = response.razorpay_subscription_id || '';
            paramsObj.is_subscription = '1';
        } else {
            paramsObj.razorpay_order_id = response.razorpay_order_id || '';
        }

        const params = new URLSearchParams(paramsObj);

        const that = this;
        const xhr = new XMLHttpRequest();
        xhr.open('POST', window.fluentcart_checkout_vars.ajaxurl, true);
        xhr.setRequestHeader('Content-Type', 'application/x-www-form-urlencoded');

        xhr.onload = function () {
            if (xhr.status >= 200 && xhr.status < 300) {
                try {
                    const res = JSON.parse(xhr.responseText);

                    if (res?.data?.pending) {
                        that.showPendingMessage(res.data.message);
                        return;
                    }

                    if (res?.data?.redirect_url || res?.redirect_url) {
                        const redirectUrl = res?.data?.redirect_url || res?.redirect_url;
                        that.paymentLoader.triggerPaymentCompleteEvent(res);
                        that.paymentLoader?.changeLoaderStatus(that.$t('Payment successful! Redirecting...'));
                        
                        window.location.href = redirectUrl;
                    } else {
                        that.handleRazorpayError(new Error(res?.data?.message || res?.message || 'Payment verification failed'));
                    }
                } catch (error) {
                    console.error('Error parsing response:', error);
                    that.handleRazorpayError(error);
                }
            } else {
                that.handleRazorpayError(new Error('Network error: ' + xhr.status));
            }
        };

        xhr.onerror = function () {
            try {
                const err = JSON.parse(xhr.responseText);
                that.handleRazorpayError(err);
            } catch (e) {
                console.error('An error occurred:', e);
                that.handleRazorpayError(e);
            }
        };

        xhr.send(params.toString());
    }

    // Paid at Razorpay, confirmation still running: keep Place Order disabled.
    showPendingMessage(message) {
        const razorpayContainer = document.querySelector('.fluent-cart-checkout_embed_payment_container_razorpay');
        if (razorpayContainer) {
            const notice = document.createElement('div');
            notice.textContent = message;
            notice.style.fontSize = '14px';
            notice.style.padding = '10px';
            razorpayContainer.appendChild(notice);
            razorpayContainer.style.display = 'block';
        }

        this.paymentLoader.hideLoader();
    }

    handlePaymentCancel() {
        this.paymentLoader.hideLoader();
        this.paymentLoader.enableCheckoutButton(this.submitButton.text);
    }

    handleRazorpayError(err) {
        let errorMessage = this.$t('An unknown error occurred');

        if (err?.message) {
            try {
                const jsonMatch = err.message.match(/{.*}/s);
                if (jsonMatch) {
                    errorMessage = JSON.parse(jsonMatch[0]).message || errorMessage;
                } else {
                    errorMessage = err.message;
                }
            } catch {
                errorMessage = err.message || errorMessage;
            }
        }

        let razorpayContainer = document.querySelector('.fluent-cart-checkout_embed_payment_container_razorpay');
        let tempMessage = this.$t('Something went wrong');

        if (razorpayContainer) {
            razorpayContainer.innerHTML += '<div id="fct_loading_payment_processor">' + this.$t(tempMessage) + '</div>';
            razorpayContainer.style.display = 'block';
            razorpayContainer.querySelector('#fct_loading_payment_processor').style.color = '#dc3545';
            razorpayContainer.querySelector('#fct_loading_payment_processor').style.fontSize = '14px';
            razorpayContainer.querySelector('#fct_loading_payment_processor').style.padding = '10px';
        }
         
        this.paymentLoader.hideLoader();
        this.paymentLoader?.enableCheckoutButton(this.submitButton?.text || this.$t('Place Order'));
    }
}

window.addEventListener("fluent_cart_load_payments_razorpay", function (e) {
    console.log('fluent_cart_load_payments_razorpay');
    const translate = window.fluentcart.$t;

    const razorpayContainer = document.querySelector('.fluent-cart-checkout_embed_payment_container_razorpay');
    if (razorpayContainer && razorpayContainer.children.length > 0) {
        razorpayContainer.dataset.hasCustomContent = 'true';
    }
    
    addLoadingText();
    fetch(e.detail.paymentInfoUrl, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "X-WP-Nonce": e.detail.nonce,
        },
        credentials: 'include'
    }).then(async (response) => {
        response = await response.json();
        if (response?.status === 'failed') {
            displayErrorMessage(response?.message);
            return;
        }
        new RazorpayCheckout(e.detail.form, e.detail.orderHandler, response, e.detail.paymentLoader).init();
    }).catch(error => {
        const translations = window.fct_razorpay_data?.translations || {};
        function $t(string) {
            return translations[string] || string;
        }
        let message = error?.message || $t('An error occurred while loading Razorpay.');
        displayErrorMessage(message);
    });

    function displayErrorMessage(message) {
        const errorDiv = document.createElement('div');
        errorDiv.style.color = 'red';
        errorDiv.style.padding = '10px';
        errorDiv.style.fontSize = '14px';
        errorDiv.className = 'fct-error-message';
        errorDiv.textContent = message;

        const razorpayContainer = document.querySelector('.fluent-cart-checkout_embed_payment_container_razorpay');
        if (razorpayContainer) {
            razorpayContainer.appendChild(errorDiv);
        }

        const loadingElement = document.getElementById('fct_loading_payment_processor');
        if (loadingElement) {
            loadingElement.remove();
        }
        return;
    }

    function addLoadingText() {
        let razorpayButtonContainer = document.querySelector('.fluent-cart-checkout_embed_payment_container_razorpay');
        if (razorpayButtonContainer) {
            if (razorpayButtonContainer.dataset.hasCustomContent === 'true') {
                return;
            }
            const loadingMessage = document.createElement('p');
            loadingMessage.id = 'fct_loading_payment_processor';
            loadingMessage.className = 'fct-razorpay-loading';
            const translations = window.fct_razorpay_data?.translations || {};
            function $t(string) {
                return translations[string] || string;
            }
            loadingMessage.textContent = $t('Loading Payment Processor...');
            razorpayButtonContainer.appendChild(loadingMessage);
        }
    }
});

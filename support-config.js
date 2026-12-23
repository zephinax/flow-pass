/**
 * FlowPass — Centralized Support & Appreciation Configuration
 *
 * Customize your donation links, crypto wallet addresses, and community links
 * here without touching HTML or rendering logic.
 *
 * - Set `enabled: false` on any item or section to hide it.
 * - Replace placeholder values (e.g., `YOUR_*`) with your real details.
 * - Add new items to `financial.otherMethods`, `crypto.currencies`, or `community.items`
 *   to automatically render new cards in the UI.
 */
(function (root, factory) {
  const config = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = config;
  }
  if (typeof root !== 'undefined') {
    root.FLOWPASS_SUPPORT_CONFIG = config;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const PROJECT_URL = 'https://github.com/zephinax/flow-pass';
  const PROJECT_SHARE_TEXT =
    'Check out FlowPass — an open-source, 100% local browser extension to access Google Flow seamlessly!';

  return {
    enabled: true,

    header: {
      tag: 'Support & Gratitude',
      title: 'Built with Care, Shared Freely',
      subtitle:
        'FlowPass is free, open-source, and built with zero telemetry. If it saves you time or makes your workflow smoother, there are many meaningful ways to show appreciation.',
      gratitudeNote:
        'Every star, bug report, kind word, or coffee helps keep FlowPass independent, maintained, and accessible for everyone.'
    },

    financial: {
      buyMeACoffee: {
        enabled: false,
        badge: 'Custom Amount',
        title: 'Buy Me a Coffee',
        description:
          'Treat the developer to a coffee with any amount you choose. A simple, friendly way to say thanks and fuel late-night updates.',
        buttonText: 'Support with a Coffee',
        url: 'https://buymeacoffee.com/YOUR_USERNAME',
        note: 'Pay any amount you like — no account required.'
      },

      // Add external payment links here if needed in the future
      otherMethods: []
    },

    crypto: {
      enabled: true,
      badge: 'Crypto Support',
      title: 'Crypto Donations',
      description:
        'Select a currency below and copy the wallet address with one click.',
      // Add, remove, or reorder networks/currencies as needed
      currencies: [
        {
          id: 'gram',
          enabled: true,
          symbol: 'GRAM',
          name: 'Gram',
          network: 'TON Network',
          address: 'UQCu80trC8_-8DnwImttKu3zgAVofqGUaA4eXYunpOzwqOqs',
          accent: 'cyan'
        },
        {
          id: 'usdt',
          enabled: true,
          symbol: 'USDT',
          name: 'Tether',
          network: 'TRC20 (Tron)',
          address: 'UQCu80trC8_-8DnwImttKu3zgAVofqGUaA4eXYunpOzwqOqs',
          accent: 'mint'
        }
      ]
    },

    community: {
      enabled: true,
      title: 'Other Meaningful Ways to Support',
      subtitle:
        'Financial support is never expected. Helping the project grow and improving it for the community means just as much.',
      items: [
        {
          id: 'github-star',
          enabled: true,
          type: 'link',
          icon: 'star',
          title: 'Star on GitHub',
          description:
            'Give the repository a star so more people can discover FlowPass and trust its open-source code.',
          buttonText: 'Star Repository',
          url: PROJECT_URL
        },
        {
          id: 'share-friends',
          enabled: true,
          type: 'share',
          icon: 'share',
          title: 'Share with Friends',
          description:
            'Know someone struggling with regional blocks on Google Flow? Send them FlowPass in one click.',
          buttonText: 'Share FlowPass',
          shareTitle: 'FlowPass — Access Google Flow Anywhere',
          shareText: PROJECT_SHARE_TEXT,
          url: PROJECT_URL
        },
        {
          id: 'social-share',
          enabled: true,
          type: 'social',
          icon: 'megaphone',
          title: 'Spread the Word',
          description:
            'Post about FlowPass on X (Twitter) or forward it in Telegram communities to help others.',
          links: [
            {
              label: 'Share on X',
              url:
                'https://twitter.com/intent/tweet?text=' +
                encodeURIComponent(PROJECT_SHARE_TEXT) +
                '&url=' +
                encodeURIComponent(PROJECT_URL)
            },
            {
              label: 'Telegram',
              url:
                'https://t.me/share/url?url=' +
                encodeURIComponent(PROJECT_URL) +
                '&text=' +
                encodeURIComponent(PROJECT_SHARE_TEXT)
            }
          ]
        },
        {
          id: 'contribute-bugs',
          enabled: true,
          type: 'link',
          icon: 'code',
          title: 'Report Bugs & Contribute',
          description:
            'Spot an issue or want to improve the engine? Open an issue or submit a pull request on GitHub.',
          buttonText: 'Contribute on GitHub',
          url: PROJECT_URL + '/blob/main/CONTRIBUTING.md'
        },
        {
          id: 'feedback-ideas',
          enabled: true,
          type: 'link',
          icon: 'message',
          title: 'Feedback & Feature Ideas',
          description:
            'Have an idea for a new feature or workflow improvement? Share your thoughts with the developer.',
          buttonText: 'Suggest a Feature',
          url: PROJECT_URL + '/issues/new/choose'
        }
      ]
    }
  };
});

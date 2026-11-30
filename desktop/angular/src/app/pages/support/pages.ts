export interface PageSections {
  title?: string;
  choices: SupportType[];
  style?: 'small';
}

export interface QuestionSection {
  title: string;
  help?: string;
}

export interface SupportPage {
  type?: undefined;
  id: string;
  title: string;
  shortHelp: string;
  repoHelp?: string;
  prologue?: string;
  epilogue?: string;
  sections: QuestionSection[];
  privateTicket?: boolean;
  ghIssuePreset?: string;
  includeDebugData?: boolean;
  repositories?: { repo: string, name: string }[];
}

export interface ExternalLink {
  type: 'link',
  url: string,
  title: string;
  shortHelp: string;
}

export type SupportType = SupportPage | ExternalLink;

/**
 * All human readable texts in this file are i18n keys, not the texts
 * themselves. They are resolved to the currently selected language in the
 * templates (via the `translate` pipe) and - where the text is not rendered
 * but sent to the Support Hub - via TranslateService in support-form.ts.
 *
 * Structure of the keys:
 *   support.page.sections.<section>      section headline
 *   support.page.<choice>.title|shortHelp|repoHelp
 *   support.form.<choice>.<question>.title|help
 *   support.form.dialog.<dialog>.*
 */
export const supportTypes: PageSections[] = [
  {
    title: "support.page.sections.resources",
    choices: [
      {
        type: 'link',
        title: 'support.page.wiki.title',
        url: 'https://wiki.safing.io/?source=Portmaster',
        shortHelp: 'support.page.wiki.shortHelp',
      },
      {
        type: 'link',
        title: 'support.page.handbook.title',
        url: 'https://docs.safing.io/portmaster/settings?source=Portmaster',
        shortHelp: 'support.page.handbook.shortHelp'
      },
      {
        type: 'link',
        title: 'support.page.blog.title',
        url: 'https://safing.io/blog?source=Portmaster',
        shortHelp: 'support.page.blog.shortHelp',
      }
    ]
  },
  {
    title: "support.page.sections.communities",
    style: 'small',
    choices: [
      {
        type: 'link',
        title: 'support.page.discord.title',
        url: 'https://safing.io/discord',
        shortHelp: 'support.page.discord.shortHelp'
      },
      {
        type: 'link',
        title: 'support.page.mastodon.title',
        url: 'https://fosstodon.org/@safing',
        shortHelp: 'support.page.mastodon.shortHelp'
      },
      {
        type: 'link',
        title: 'support.page.twitter.title',
        url: 'https://twitter.com/SafingIO',
        shortHelp: 'support.page.twitter.shortHelp'
      },
      {
        type: 'link',
        title: 'support.page.email.title',
        url: 'mailto:support@safing.io',
        shortHelp: 'support.page.email.shortHelp'
      }
    ]
  },
  {
    title: "support.page.sections.makeReport",
    style: 'small',
    choices: [
      {
        id: "report-bug",
        title: "support.page.reportBug.title",
        shortHelp: "support.page.reportBug.shortHelp",
        repoHelp: "support.page.reportBug.repoHelp",
        sections: [
          {
            title: "support.form.reportBug.whatHappened.title",
            help: "support.form.reportBug.whatHappened.help"
          },
          {
            title: "support.form.reportBug.expected.title",
            help: "support.form.reportBug.expected.help"
          },
          {
            title: "support.form.reportBug.reproduce.title",
            help: "support.form.reportBug.reproduce.help"
          },
          {
            title: "support.form.reportBug.additionalInfo.title",
            help: "support.form.reportBug.additionalInfo.help"
          },
        ],
        includeDebugData: true,
        privateTicket: true,
        ghIssuePreset: "report-bug.md",
        repositories: []
      },
      {
        id: "give-feedback",
        title: "support.page.feedback.title",
        shortHelp: "support.page.feedback.shortHelp",
        repoHelp: "support.page.feedback.repoHelp",
        sections: [
          {
            title: "support.form.feedback.addOrChange.title",
          },
          {
            title: "support.form.feedback.whyNeeded.title"
          }
        ],
        includeDebugData: false,
        privateTicket: true,
        ghIssuePreset: "suggest-feature.md",
        repositories: []
      },
      {
        id: "compatibility-report",
        title: "support.page.compatibility.title",
        shortHelp: "support.page.compatibility.shortHelp",
        sections: [
          {
            title: "support.form.compatibility.whatWorked.title",
            help: "support.form.compatibility.whatWorked.help"
          },
          {
            title: "support.form.compatibility.whatDidntWork.title",
            help: "support.form.compatibility.whatDidntWork.help"
          },
          {
            title: "support.form.compatibility.additionalInfo.title",
            help: "support.form.compatibility.additionalInfo.help"
          },
        ],
        includeDebugData: true,
        privateTicket: true,
        ghIssuePreset: "report-compatibility.md",
        repositories: [] // not needed with the default being "portmaster"
      },
    ],
  }
]

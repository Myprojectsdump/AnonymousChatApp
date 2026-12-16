/**
 * Terms of Service and Privacy Policy, written to match what the code does.
 *
 * Before launch: replace both placeholders below, and have a lawyer check the text for the
 * countries you operate in.
 */
import { APP_NAME } from '../lib/brand.ts'

export const CONTACT = 'amazechat@gmail.com'
const OPERATOR = 'AmazeChat.com'

export type LegalDocument = {
  title: string
  updated: string
  sections: readonly { heading: string; paragraphs: readonly string[] }[]
}

export const TERMS: LegalDocument = {
  title: 'Terms of Service',
  updated: '15 December 2026',
  sections: [
    {
      heading: 'Who runs this service',
      paragraphs: [
        `${APP_NAME} is run by ${OPERATOR}. By entering, you agree to these terms. If you do not agree, please do not use it.`,
      ],
    },
    {
      heading: 'Adults only',
      paragraphs: [
        `You must be 18 or older, and old enough to agree to these terms where you live. ${APP_NAME} is not for children. If someone seems to be under 18, stop the chat and report them.`,
      ],
    },
    {
      heading: 'Free speech, in text only',
      paragraphs: [
        `${APP_NAME} connects two people at a time for a private conversation. You can write text and emoji and send the stickers and animations that are built in. Nobody can send photos, videos, audio or files.`,
        'We do not read or pre-screen messages, and we cannot, because they are encrypted. What you and others write is each person’s own responsibility. You may meet opinions and language you dislike. You can leave any chat at any time.',
      ],
    },
    {
      heading: 'What is not allowed',
      paragraphs: [
        'Do not use the service for anything illegal. In particular: no sexual content involving minors, no threats or incitement to violence, no stalking or harassment, no sharing of someone’s private information, no fraud, no spam, and no automated use.',
        'Links and email addresses cannot be sent or shown, because they are used for scams and phishing. Trying again and again leads to a ban.',
        'Do not try to break, overload or get around the security of the service.',
      ],
    },
    {
      heading: 'Staying safe',
      paragraphs: [
        'You do not know who you are talking to. Do not share your full name, address, workplace, passwords or payment details. Never send money to someone you met here.',
        'Block ends a chat and makes sure that the two of you are not matched again. “Don’t match us again” does only the second part, and the chat goes on. Report tells us which account you mean and why, and the two of you are not matched again. Reports do not contain your messages. In an emergency, contact your local emergency services, because we cannot monitor chats.',
      ],
    },
    {
      heading: 'Chats stay open until someone ends them',
      paragraphs: [
        'A chat does not expire. It stays open when you close the app or go offline, until one of you skips. If you become friends, the chat becomes permanent until one of you removes or blocks the other.',
      ],
    },
    {
      heading: 'Your device is your account',
      paragraphs: [
        'There is no password and no recovery. Your encryption keys exist only in the browser you use. If you clear its data, use a private window, or lose the device, your chats and friends cannot be restored, not even by us.',
      ],
    },
    {
      heading: 'Suspension',
      paragraphs: [
        'Bans are set automatically after three tries to send a link within a day, or when several different people report an account. The first ban lasts 7 days. The second one does not end. If you think a ban is a mistake, write to us.',
        'We may limit or remove accounts that break these terms or that are reported for serious reasons, and we may change or stop the service.',
      ],
    },
    {
      heading: 'No warranty',
      paragraphs: [
        'The service is provided as it is, without a promise that it is always available, free of errors or suitable for your purpose. As far as the law allows, we are not liable for what other users write or do, or for lost messages. Nothing here limits rights that the law does not allow to be limited.',
      ],
    },
    {
      heading: 'Changes and contact',
      paragraphs: [
        `If we change these terms in an important way, we will say so in the app. Questions: ${CONTACT}.`,
      ],
    },
  ],
}

export const PRIVACY: LegalDocument = {
  title: 'Privacy Policy',
  updated: '16 December 2026',
  sections: [
    {
      heading: 'In short',
      paragraphs: [
        'No name, email address or phone number is needed. Messages are encrypted on your device, and only the person you chat with can decrypt them. There are no ads and no tracking.',
        `${OPERATOR} is responsible for your data. Contact: ${CONTACT}.`,
      ],
    },
    {
      heading: 'End-to-end encryption',
      paragraphs: [
        'Your browser creates its own keys. The private keys are stored so that they cannot be exported, not even by this app, and they never leave the device. Every message is encrypted with AES-256-GCM before it is sent. This also covers stickers, games, replies and edits.',
        'The emoji code at the top of each chat lets both of you check that nobody is in between. If you use different devices or browsers, each one is a separate, unconnected identity.',
      ],
    },
    {
      heading: 'What our server stores',
      paragraphs: [
        'About you: a random ID, your display name, your username and generated face, your gender, who you are looking for, your region, your interests and who may see them, your public keys, your karma score, and when you were last active.',
        'About chats: who chatted with whom and when, which interests you shared or whether you met through tonight’s topic, who ended it, encrypted messages, when each was sent or edited, and emoji reactions. Reactions are not encrypted.',
        'For protection: when you passed the human check, when you changed your name, how often the app refused to send a link (never which link), people you do not want to be matched with, and bans.',
        'About the daily poll: which answer you picked on which day. Other people only see how many voted for each answer, never who.',
        'About Premium: your invite link, who joined through it, whether their invite has counted, and until when you have Premium. If you join through someone’s link, they see that one more friend has joined, but not who you are.',
        'About safety: friend requests, friendships and their streaks, blocks, karma votes, and reports with the reason and any note you write. Notes in reports can be read by us.',
        'People you have shared a chat with can open your profile. It shows your name and face, your gender if you gave one, your karma score and the day you joined. Nobody else can see it, and nobody can search for you.',
        'You decide in Settings who can see your interests: everyone you chat with, only your friends, or no one. Only friends is the setting at the start. It works both ways, so you see the interests of people who can also see yours. When you are matched, the interests you have in common are named to both of you, unless one of you chose no one.',
        'While a chat is open, the other person can see whether you are online. While you have at least one friend and the app is open, your random ID is listed as online. Nobody is ever told whether you have read a message.',
      ],
    },
    {
      heading: 'What stays on your device',
      paragraphs: [
        'Your keys, a readable copy of your messages, your settings, the list of recent chats, and how far you have read. Anyone who can unlock this device can read them. “Reset my device data” in Settings deletes all of it.',
      ],
    },
    {
      heading: 'Sharing a moment',
      paragraphs: [
        'Share Moment draws a picture of up to four messages on your device. Nothing is uploaded to us. Names, usernames, times and safety codes are left out, and the two people are called You and Stranger. What was said can still be private, so think of the other person before you post it.',
      ],
    },
    {
      heading: 'Optional translation',
      paragraphs: [
        'Translation is off until you ask for it. The first time, the app asks for your permission. The text of each message you translate is then sent, without encryption, to MyMemory, a service of Translated. Nothing else is sent, and messages that you do not translate stay private. MyMemory also sees your IP address, and its own privacy policy applies.',
      ],
    },
    {
      heading: 'Optional alerts',
      paragraphs: [
        'If you switch on message alerts, your browser gives this device an address at its own push service, run by Google, Apple, Mozilla or Microsoft. Our server keeps that address and uses it to tell you that somebody wrote or wants to be friends. The alert contains their display name and never the message. It is encrypted on its way to your device, but the push service can see when you get one. Switching alerts off deletes the address.',
      ],
    },
    {
      heading: 'Protection against bots',
      paragraphs: [
        'Before your first chat you solve a small picture puzzle, and your device does a short calculation. Both run in this app and on our server, and no other company is involved.',
        'When you first enter, we may also use Cloudflare Turnstile to check that you are a person. Cloudflare then receives technical data such as your IP address and details about your browser, and uses it to detect bots.',
      ],
    },
    {
      heading: 'Our provider',
      paragraphs: [
        'The database and the live connection run at Supabase, which processes data for us and sees technical data such as your IP address in its logs.',
      ],
    },
    {
      heading: 'Why we may use this data',
      paragraphs: [
        'To find you a partner, deliver messages and keep friends connected, which is the service you ask for, and to prevent abuse. Gender and interests are your choice, and you can leave both open. We do not sell data.',
      ],
    },
    {
      heading: 'How long it is kept',
      paragraphs: [
        'Open chats are kept without a time limit, so that you can come back days later. Encrypted messages and chat records also stay on the server after a chat ends, and after you reset your device. Nobody can read those messages without the keys.',
        `Deleting a message removes its encrypted content from the server at once. To have everything about your random ID deleted, write to ${CONTACT} and include the anonymous ID shown in Settings, before you reset the device.`,
      ],
    },
    {
      heading: 'Your rights',
      paragraphs: [
        `Depending on where you live, you can ask for a copy of your data, have it corrected or deleted, object to its use, or complain to a data protection authority. Write to ${CONTACT}.`,
      ],
    },
  ],
}

import { DEMO_STORAGE_KEYS, loadDemo, saveDemo } from './demoPersist.js'
import { getListing, marketplaceListings } from './marketplace.js'
import { useLiveBackend } from '../lib/env.js'
import { queryClient } from '../lib/queryClient.js'
import * as ChatService from '../services/chat.service.js'

const chatListeners = new Set()

export function subscribeChat(listener) {
  chatListeners.add(listener)
  return () => chatListeners.delete(listener)
}

export const inboxQueryKey = (params = {}) => ['chat-inbox', params]
export const conversationQueryKey = (id) => ['chat-conversation', id]

export async function fetchInboxThreads(params = {}) {
  if (!useLiveBackend()) return getInboxThreadsMock(params)
  return ChatService.listInbox(params)
}

export async function fetchConversation(chatId, state = {}) {
  if (!useLiveBackend()) return getConversationMock(chatId, state)
  return ChatService.getOrStartConversation(chatId, state)
}

export async function sendChatMessageLive(conversationId, payload) {
  if (!useLiveBackend()) return null
  return ChatService.sendMessage(conversationId, payload)
}

export async function markChatReadLive(conversationId) {
  if (!useLiveBackend()) return null
  return ChatService.markRead(conversationId)
}

export async function setChatMutedLive(conversationId, muted) {
  if (!useLiveBackend()) return null
  return ChatService.setMuted(conversationId, muted)
}

export async function setChatArchivedLive(conversationId, archived) {
  if (!useLiveBackend()) return null
  return ChatService.setArchived(conversationId, archived)
}

export async function setChatBlockedLive(conversationId, blocked) {
  if (!useLiveBackend()) return null
  return ChatService.setBlocked(conversationId, blocked)
}

export async function startConversationLive(opts) {
  if (!useLiveBackend()) return null
  return ChatService.startConversation(opts)
}

function persistChat() {
  saveDemo(DEMO_STORAGE_KEYS.chat, conversations)
}

function notifyChat() {
  persistChat()
  chatListeners.forEach((l) => l())
}

export const inboxFilters = [
  { id: 'all', label: 'All' },
  { id: 'buying', label: 'Buying' },
  { id: 'selling', label: 'Selling' },
  { id: 'adoption', label: 'Adoption' },
  { id: 'unread', label: 'Unread' },
]

export const quickReplies = [
  'Is it still available?',
  'Can I see more photos?',
  'Where can we meet?',
  'Is the price negotiable?',
]

export const reportChatReasons = [
  { id: 'scam', label: 'Scam' },
  { id: 'payment', label: 'Asking for payment upfront' },
  { id: 'welfare', label: 'Animal welfare concern' },
  { id: 'harassment', label: 'Harassment' },
  { id: 'other', label: 'Other' },
]

export const attachActions = [
  { id: 'photo', label: 'Photo', icon: 'image' },
  { id: 'camera', label: 'Camera', icon: 'camera' },
  { id: 'location', label: 'Location', icon: 'pin' },
  { id: 'offer', label: 'Make an offer', icon: 'offer' },
]

export const autoReplies = [
  'Yes, still available! When can you visit?',
  'I can send more photos this evening 😊',
  'We can meet in Maadi near St. 9.',
  'I can do 3,200 EGP if you pick up today.',
]

function listingThumb(listingId) {
  const listing = getListing(listingId)
  if (!listing) return null
  return {
    id: listing.id,
    title: listing.title,
    price: listing.price,
    type: listing.type,
    badge: listing.badge,
    tone: listing.tone,
    status: listing.status,
    photo: listing.photos[0],
  }
}

/** Seed inbox conversations */
const seedConversations = [
  {
    id: 'chat-nour-golden',
    peer: {
      id: 'nour',
      name: 'Nour A.',
      avatar: '/photos/seller2.jpg',
      verified: true,
      online: true,
      lastSeen: null,
      phone: '+20 100 555 0188',
    },
    listingId: 'golden',
    role: 'buying',
    category: 'sale',
    unread: 2,
    muted: false,
    archived: false,
    blocked: false,
    updatedAt: '10:42 AM',
    preview: 'Yes, still available! When can you visit?',
    messages: [
      {
        id: 'm1',
        from: 'me',
        type: 'text',
        text: 'Hi! Is the golden still available?',
        time: '10:30 AM',
        status: 'read',
        day: 'Today',
      },
      {
        id: 'm2',
        from: 'them',
        type: 'text',
        text: 'Yes, still available! When can you visit?',
        time: '10:42 AM',
        day: 'Today',
      },
      {
        id: 'm3',
        from: 'them',
        type: 'photo',
        image: '/photos/buddy.jpg',
        time: '10:42 AM',
        day: 'Today',
      },
    ],
  },
  {
    id: 'chat-hassan-adopt',
    peer: {
      id: 'hassan',
      name: 'Hassan R.',
      avatar: '/photos/seller3.jpg',
      verified: true,
      online: false,
      lastSeen: 'Last seen 1h ago',
      phone: '+20 111 222 3344',
    },
    listingId: 'adopt-golden',
    role: 'buying',
    category: 'adoption',
    unread: 0,
    muted: false,
    archived: false,
    blocked: false,
    updatedAt: 'Yesterday',
    preview: 'She is great with kids and crate trained.',
    messages: [
      {
        id: 'm1',
        from: 'me',
        type: 'text',
        text: 'Hi, interested in adopting. What’s her temperament like?',
        time: '4:10 PM',
        status: 'read',
        day: 'Yesterday',
      },
      {
        id: 'm2',
        from: 'them',
        type: 'text',
        text: 'She is great with kids and crate trained.',
        time: '4:28 PM',
        day: 'Yesterday',
      },
      {
        id: 'm3',
        from: 'them',
        type: 'location',
        label: 'Meet here',
        place: 'Maadi, St. 9',
        mapImage: '/photos/food-b.jpg',
        time: '4:30 PM',
        day: 'Yesterday',
      },
    ],
  },
  {
    id: 'chat-selling-rex',
    peer: {
      id: 'sara',
      name: 'Sara M.',
      avatar: '/photos/seller4.jpg',
      verified: false,
      online: true,
      lastSeen: null,
      phone: '+20 101 444 7788',
    },
    listingId: 'rex-home',
    role: 'selling',
    category: 'sale',
    unread: 1,
    muted: false,
    archived: false,
    blocked: false,
    updatedAt: '9:15 AM',
    preview: 'Can you do 2,200 EGP?',
    messages: [
      {
        id: 'm1',
        from: 'them',
        type: 'text',
        text: 'Hi! Is Rex still for sale?',
        time: '9:02 AM',
        day: 'Today',
      },
      {
        id: 'm2',
        from: 'me',
        type: 'text',
        text: 'Yes he is — vaccinated and microchipped.',
        time: '9:08 AM',
        status: 'delivered',
        day: 'Today',
      },
      {
        id: 'm3',
        from: 'them',
        type: 'offer',
        amount: '2,200 EGP',
        offerStatus: 'pending',
        time: '9:15 AM',
        day: 'Today',
      },
      {
        id: 'm4',
        from: 'them',
        type: 'text',
        text: 'Can you do 2,200 EGP?',
        time: '9:15 AM',
        day: 'Today',
      },
    ],
  },
  {
    id: 'chat-omar-sold',
    peer: {
      id: 'omar',
      name: 'Omar K.',
      avatar: '/photos/seller5.jpg',
      verified: true,
      online: false,
      lastSeen: 'Last seen 3h ago',
      phone: '+20 122 333 4455',
    },
    listingId: 'husky',
    role: 'buying',
    category: 'sale',
    unread: 0,
    muted: false,
    archived: false,
    blocked: false,
    updatedAt: 'Mon',
    preview: 'Sorry, she was just sold.',
    messages: [
      {
        id: 'm1',
        from: 'me',
        type: 'text',
        text: 'Is the husky still available?',
        time: '2:00 PM',
        status: 'read',
        day: 'Monday',
      },
      {
        id: 'm2',
        from: 'them',
        type: 'text',
        text: 'Sorry, she was just sold.',
        time: '2:40 PM',
        day: 'Monday',
      },
      {
        id: 'm3',
        from: 'me',
        type: 'voice',
        duration: '0:12',
        time: '2:45 PM',
        status: 'delivered',
        day: 'Monday',
      },
    ],
  },
]

export let conversations = loadDemo(DEMO_STORAGE_KEYS.chat, seedConversations)

function getInboxThreadsMock({ filter = 'all', query = '' } = {}) {
  const q = query.trim().toLowerCase()
  return conversations
    .filter((thread) => !thread.archived)
    .filter((thread) => {
      if (filter === 'buying') return thread.role === 'buying'
      if (filter === 'selling') return thread.role === 'selling'
      if (filter === 'adoption') return thread.category === 'adoption'
      if (filter === 'unread') return thread.unread > 0
      return true
    })
    .filter((thread) => {
      if (!q) return true
      const listing = listingThumb(thread.listingId)
      return (
        thread.peer.name.toLowerCase().includes(q) ||
        thread.preview.toLowerCase().includes(q) ||
        listing?.title.toLowerCase().includes(q)
      )
    })
    .map((thread) => ({
      ...thread,
      listing: listingThumb(thread.listingId),
    }))
}

export function getInboxThreads(params = {}) {
  if (useLiveBackend()) {
    return queryClient.getQueryData(inboxQueryKey(params)) || []
  }
  return getInboxThreadsMock(params)
}

function getConversationMock(chatId, state = {}) {
  const byId = conversations.find((c) => c.id === chatId)
  if (byId) {
    return {
      ...byId,
      listing: listingThumb(byId.listingId),
      messages: byId.messages.map((m) => ({ ...m })),
    }
  }

  const byPeer = conversations.find((c) => c.peer.id === chatId)
  if (byPeer) {
    return {
      ...byPeer,
      listing: listingThumb(byPeer.listingId),
      messages: byPeer.messages.map((m) => ({ ...m })),
    }
  }

  const listingId = state.listingId
  const listing = listingId ? getListing(listingId) : null
  const seller = listing?.seller
  if (seller) {
    return {
      id: chatId,
      peer: {
        id: seller.id,
        name: state.name || seller.name,
        avatar: seller.avatar,
        verified: seller.verified,
        online: false,
        lastSeen: seller.replyTime,
        phone: seller.phone,
      },
      listingId: listing.id,
      listing: listingThumb(listing.id),
      role: 'buying',
      category: listing.type === 'adopt' ? 'adoption' : 'sale',
      unread: 0,
      muted: false,
      archived: false,
      blocked: false,
      updatedAt: 'Now',
      preview: '',
      messages: [],
      isNew: true,
    }
  }

  // Rider / fallback chat
  return {
    id: chatId,
    peer: {
      id: chatId,
      name: state.name || 'Petze user',
      avatar: '/photos/vet-ahmed.jpg',
      verified: false,
      online: true,
      lastSeen: null,
      phone: null,
    },
    listingId: null,
    listing: null,
    role: 'buying',
    category: 'sale',
    unread: 0,
    muted: false,
    archived: false,
    blocked: false,
    updatedAt: 'Now',
    preview: '',
    messages: [
      {
        id: 'm0',
        from: 'them',
        type: 'text',
        text: `Hi, this is ${state.name || 'your contact'} on Petze.`,
        time: 'Just now',
        day: 'Today',
      },
    ],
    isNew: true,
  }
}

export function getConversation(chatId, state = {}) {
  if (useLiveBackend()) {
    return queryClient.getQueryData(conversationQueryKey(chatId)) || null
  }
  return getConversationMock(chatId, state)
}

export function formatNow() {
  return new Date().toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  })
}

export function nextAutoReply(index) {
  return autoReplies[index % autoReplies.length]
}

export function marketplaceHasUnread() {
  if (useLiveBackend()) {
    const threads = queryClient.getQueryData(inboxQueryKey({})) || []
    return threads.some((c) => c.unread > 0 && !c.archived)
  }
  return conversations.some((c) => c.unread > 0 && !c.archived)
}

export function updateOfferStatus(chatId, messageId, offerStatus, counterAmount, opts = {}) {
  const thread = conversations.find((c) => c.id === chatId)
  if (!thread) return null
  const msg = thread.messages.find((m) => m.id === messageId && m.type === 'offer')
  if (!msg) return null

  if (offerStatus === 'counter' && counterAmount) {
    msg.offerStatus = 'countered'
    thread.messages.push({
      id: `m-${Date.now()}`,
      from: 'me',
      type: 'offer',
      amount: counterAmount,
      offerStatus: 'pending',
      time: formatNow(),
      day: 'Today',
    })
    thread.preview = `Counter · ${counterAmount}`
  } else {
    msg.offerStatus = offerStatus
    thread.preview =
      offerStatus === 'accepted'
        ? `Accepted · ${msg.amount}`
        : offerStatus === 'declined'
          ? `Declined · ${msg.amount}`
          : thread.preview
  }
  thread.updatedAt = formatNow()
  notifyChat()

  if (!opts.skipVendorSync) {
    import('./vendorKennel.js').then(({ syncOfferFromApp }) => {
      syncOfferFromApp(chatId, messageId, offerStatus === 'counter' ? 'countered' : offerStatus)
    })
  }
  return thread
}

export function persistOfferMessage(chatId, message) {
  const thread = conversations.find((c) => c.id === chatId)
  if (!thread) return null
  thread.messages.push(message)
  thread.preview = message.amount ? `Offer · ${message.amount}` : thread.preview
  thread.updatedAt = formatNow()
  notifyChat()
  return thread
}

export { marketplaceListings }

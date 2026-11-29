import { getRandomAudio } from './sources-audio'
import { getRandomImage } from './sources-images'
import { getRandomVideo } from './sources-videos'
import { getRandomQuote } from './sources-quotes'
import { getRandomLink } from './sources-links'

const getMediaType = (url: string, defaultType: 'video' | 'audio') => {
  const u = url.trim().toLowerCase()
  if (u.startsWith('<iframe') || u.includes('<div') || u.includes('<script')) return 'iframe'
  return defaultType
}

const commonSources = [
  { name: 'VnExpress', url: 'https://vnexpress.net', license: 'Used with permission' },
  { name: 'Zing News', url: 'https://zingnews.vn', license: 'CC BY 4.0' },
  { name: 'The Verge', url: 'https://theverge.com', license: 'Licensed' },
  { name: 'TechCrunch', url: 'https://techcrunch.com', license: 'Standard' }
]

const getRandomSource = () => (Math.random() > 0.8 ? commonSources[Math.floor(Math.random() * commonSources.length)] : null)

export default [
  // AI Trends
  ...Array.from({ length: getRandomInteger(12, 26) }).map((_, i) => {
    const title = {
      en: `Generative AI Breakthrough ${i + 1}: Transforming Industries`,
      vi: `Đột phá AI tạo sinh ${i + 1}: Cách mạng hóa các ngành công nghiệp`
    }
    const excerpt = {
      en: 'Exploring how the latest AI models are reshaping business operations.',
      vi: 'Khám phá cách các mô hình AI mới nhất đang tái cấu trúc hoạt động kinh doanh.'
    }
    const thumbnail = getRandomImage()
    const tags = ['ai', 'future', 'trend']

    return {
      title,
      slug: {
        en: `gen-ai-breakthrough-${i + 1}`,
        vi: `dot-pha-ai-tao-sinh-${i + 1}`
      },
      excerpt,
      content: {
        en: `<article class='prose lg:prose-xl'><p>Artificial intelligence continues to evolve at a breakneck pace. This latest development marks a significant milestone.</p><img src='${thumbnail}' alt='AI' class='rounded-lg shadow-md my-6' /><p>Companies are now adopting these technologies to improve efficiency and reduce costs.</p></article>`,
        vi: `<article class='prose lg:prose-xl'><p>Trí tuệ nhân tạo tiếp tục phát triển với tốc độ chóng mặt. Sự phát triển mới nhất này đánh dấu một cột mốc quan trọng.</p><img src='${thumbnail}' alt='AI' class='rounded-lg shadow-md my-6' /><p>Các công ty hiện đang áp dụng các công nghệ này để nâng cao hiệu quả và giảm chi phí.</p></article>`
      },
      categories: ['ai-trends'],
      tags,
      source: getRandomSource(),
      type: 'post',
      status: 'published',
      format: 'standard',
      thumbnail,
      views: getRandomInteger(100, 5000),
      display: {
        priority: (i % 8 === 0) ? 10 : getRandomInteger(0, 5),
        flags: (i % 8 === 0) ? ['featured'] : (i % 5 === 0 ? ['hot'] : []),
        showOnHome: i % 4 === 0 // Show 25% on home
      },
      seo: {
        title,
        description: excerpt,
        keywords: {
          en: tags,
          vi: ['ai', 'tương lai', 'xu hướng']
        },
        image: thumbnail,
        ogType: 'article',
        robots: 'index, follow'
      }
    }
  }),

  // Tutorials
  ...Array.from({ length: getRandomInteger(12, 26) }).map((_, i) => {
    const title = {
      en: `Mastering Nuxt 4: Part ${i + 1} - Advanced Patterns`,
      vi: `Làm chủ Nuxt 4: Phần ${i + 1} - Các khuôn mẫu nâng cao`
    }
    const excerpt = {
      en: 'A comprehensive guide to building modern apps with Nuxt 4.',
      vi: 'Hướng dẫn toàn diện để xây dựng các ứng dụng hiện đại với Nuxt 4.'
    }
    const thumbnail = getRandomImage()
    const tags = ['nuxt', 'vue', 'coding']

    return {
      title,
      slug: {
        en: `mastering-nuxt-4-part-${i + 1}`,
        vi: `lam-chu-nuxt-4-phan-${i + 1}`
      },
      excerpt,
      content: {
        en: `<article class='prose lg:prose-xl'><p>In this tutorial, we dive deep into the core concepts of Nuxt 4.</p><img src='${getRandomImage()}' alt='Coding' class='rounded-lg shadow-md my-6' /><p>Follow these steps to optimize your development workflow.</p></article>`,
        vi: `<article class='prose lg:prose-xl'><p>Trong bài hướng dẫn này, chúng ta sẽ đi sâu vào các khái niệm cốt lõi của Nuxt 4.</p><img src='${getRandomImage()}' alt='Lập trình' class='rounded-lg shadow-md my-6' /><p>Thực hiện các bước sau để tối ưu hóa quy trình phát triển của bạn.</p></article>`
      },
      categories: ['tutorials'],
      tags,
      type: 'post',
      status: 'published',
      format: 'standard',
      thumbnail,
      views: getRandomInteger(100, 3000),
      display: {
        priority: (i === 0) ? 8 : getRandomInteger(0, 3),
        flags: (i % 6 === 0) ? ['hot'] : [],
        showOnHome: i % 5 === 0
      },
      seo: {
        title,
        description: excerpt,
        keywords: {
          en: tags,
          vi: ['nuxt', 'vue', 'lập trình']
        },
        image: thumbnail,
        ogType: 'article',
        robots: 'index, follow'
      }
    }
  }),

  // Gadgets
  ...Array.from({ length: getRandomInteger(12, 26) }).map((_, i) => {
    const title = {
      en: `Unboxing the Latest Gadget ${i + 1}: First Impressions`,
      vi: `Mở hộp thiết bị công nghệ mới ${i + 1}: Ấn tượng đầu tiên`
    }
    const excerpt = {
      en: 'Is this the next big thing in consumer electronics?',
      vi: 'Liệu đây có phải là bước tiến lớn tiếp theo trong đồ điện tử tiêu dùng?'
    }
    const thumbnail = getRandomImage()
    const tags = ['tech', 'gadget', 'new']

    return {
      title,
      slug: {
        en: `gadget-unboxing-${i + 1}`,
        vi: `mo-hop-thiet-bi-${i + 1}`
      },
      excerpt,
      content: {
        en: `<article class='prose lg:prose-xl'><p>We got our hands on the newest device and here is what we think.</p><img src='${thumbnail}' alt='Gadget' class='rounded-lg shadow-md my-6' /><p>The build quality is exceptional and the performance is top-notch.</p></article>`,
        vi: `<article class='prose lg:prose-xl'><p>Chúng tôi đã có trong tay thiết bị mới nhất và đây là suy nghĩ của chúng tôi.</p><img src='${thumbnail}' alt='Thiết bị' class='rounded-lg shadow-md my-6' /><p>Chất lượng hoàn thiện vượt trội và hiệu suất đạt mức tốt nhất.</p></article>`
      },
      categories: ['gadgets'],
      tags,
      type: 'post',
      status: 'published',
      format: 'standard',
      thumbnail,
      views: getRandomInteger(100, 2000),
      display: {
        priority: (i % 10 === 0) ? 5 : 0,
        flags: (i % 7 === 0) ? ['new'] : [],
        showOnHome: i % 6 === 0
      },
      seo: {
        title,
        description: excerpt,
        keywords: {
          en: tags,
          vi: ['công nghệ', 'thiết bị', 'mới']
        },
        image: thumbnail,
        ogType: 'article',
        robots: 'index, follow'
      }
    }
  }),

  // Product Reviews
  ...Array.from({ length: getRandomInteger(12, 26) }).map((_, i) => {
    const title = {
      en: `Full Review: Smart Device ${i + 1} - Worth the Hype?`,
      vi: `Đánh giá chi tiết: Thiết bị thông minh ${i + 1} - Có đáng kỳ vọng?`
    }
    const excerpt = {
      en: 'A deep dive into the features and real-world performance.',
      vi: 'Đi sâu vào các tính năng và hiệu suất thực tế.'
    }
    const thumbnail = getRandomImage()
    const tags = ['review', 'tech', 'smart']

    return {
      title,
      slug: {
        en: `product-review-${i + 1}`,
        vi: `danh-gia-san-pham-${i + 1}`
      },
      excerpt,
      content: {
        en: `<article class='prose lg:prose-xl'><p>After testing for 2 weeks, here is our definitive review.</p><img src='${thumbnail}' alt='Review' class='rounded-lg shadow-md my-6' /><p>It stands out in its category for several reasons.</p></article>`,
        vi: `<article class='prose lg:prose-xl'><p>Sau 2 tuần thử nghiệm, đây là bài đánh giá dứt khoát của chúng tôi.</p><img src='${thumbnail}' alt='Đánh giá' class='rounded-lg shadow-md my-6' /><p>Nó nổi bật trong phân khúc vì nhiều lý do.</p></article>`
      },
      categories: ['product-reviews'],
      tags,
      type: 'post',
      status: 'published',
      format: 'standard',
      thumbnail,
      views: getRandomInteger(100, 4000),
      display: {
        priority: getRandomInteger(1, 7),
        flags: ['featured'],
        showOnHome: true
      },
      seo: {
        title,
        description: excerpt,
        keywords: {
          en: tags,
          vi: ['đánh giá', 'công nghệ', 'thông minh']
        },
        image: thumbnail,
        ogType: 'article',
        robots: 'index, follow'
      }
    }
  }),

  // Case Studies
  ...Array.from({ length: getRandomInteger(12, 26) }).map((_, i) => {
    const title = {
      en: `Case Study ${i + 1}: How Company X Scaled with Tech`,
      vi: `Nghiên cứu điển hình ${i + 1}: Cách công ty X phát triển nhờ công nghệ`
    }
    const excerpt = {
      en: 'Analyzing the digital transformation journey of a startup.',
      vi: 'Phân tích hành trình chuyển đổi số của một startup.'
    }
    const thumbnail = getRandomImage()
    const tags = ['business', 'success', 'tech']

    return {
      title,
      slug: {
        en: `case-study-${i + 1}`,
        vi: `nghien-cuu-dien-hinh-${i + 1}`
      },
      excerpt,
      content: {
        en: `<article class='prose lg:prose-xl'><p>This case study explores the challenges faced and the solutions implemented.</p><img src='${thumbnail}' alt='Business' class='rounded-lg shadow-md my-6' /><p>The results were impressive, showing 200% growth.</p></article>`,
        vi: `<article class='prose lg:prose-xl'><p>Nghiên cứu điển hình này khám phá những thách thức phải đối mặt và các giải pháp đã triển khai.</p><img src='${thumbnail}' alt='Kinh doanh' class='rounded-lg shadow-md my-6' /><p>Kết quả thật ấn tượng, cho thấy sự tăng trưởng 200%.</p></article>`
      },
      categories: ['case-studies'],
      tags,
      type: 'post',
      status: 'published',
      format: 'standard',
      thumbnail,
      views: getRandomInteger(100, 1500),
      display: {
        priority: i === 0 ? 1 : 0,
        flags: []
      },
      seo: {
        title,
        description: excerpt,
        keywords: {
          en: tags,
          vi: ['kinh doanh', 'thành công', 'công nghệ']
        },
        image: thumbnail,
        ogType: 'article',
        robots: 'index, follow'
      }
    }
  }),

  // News
  ...Array.from({ length: getRandomInteger(12, 26) }).map((_, i) => {
    const title = {
      en: `Tech World Update ${i + 1}: Weekly Roundup`,
      vi: `Cập nhật Thế giới Công nghệ ${i + 1}: Điểm tin tuần`
    }
    const excerpt = {
      en: 'The most important news from the technology sector this week.',
      vi: 'Những tin tức quan trọng nhất từ lĩnh vực công nghệ trong tuần này.'
    }
    const thumbnail = getRandomImage()
    const tags = ['news', 'update', 'world']

    return {
      title,
      slug: {
        en: `tech-update-${i + 1}`,
        vi: `cap-nhat-cong-nghe-${i + 1}`
      },
      excerpt,
      content: {
        en: `<article class='prose lg:prose-xl'><p>Stay updated with the latest headlines from across the globe.</p><img src='${thumbnail}' alt='News' class='rounded-lg shadow-md my-6' /><p>The landscape of innovation is changing faster than ever.</p></article>`,
        vi: `<article class='prose lg:prose-xl'><p>Cập nhật những tiêu đề mới nhất từ khắp nơi trên thế giới.</p><img src='${thumbnail}' alt='Tin tức' class='rounded-lg shadow-md my-6' /><p>Bối cảnh của sự đổi mới đang thay đổi nhanh hơn bao giờ hết.</p></article>`
      },
      categories: ['general-news'],
      tags,
      type: 'post',
      status: 'published',
      format: 'standard',
      thumbnail,
      views: getRandomInteger(100, 1000),
      display: {
        priority: 0,
        flags: (i % 2 === 0) ? ['new'] : []
      },
      seo: {
        title,
        description: excerpt,
        keywords: {
          en: tags,
          vi: ['tin tức', 'cập nhật', 'thế giới']
        },
        image: thumbnail,
        ogType: 'article',
        robots: 'index, follow'
      }
    }
  }),

  // Gallery Formats
  ...Array.from({ length: getRandomInteger(3, 6) }).map((_, i) => {
    const title = {
      en: `Visual Inspiration Gallery ${i + 1}`,
      vi: `Bộ sưu tập cảm hứng hình ảnh ${i + 1}`
    }
    const excerpt = {
      en: 'A curated collection of beautiful photography and design.',
      vi: 'Một bộ sưu tập được tuyển chọn về nhiếp ảnh và thiết kế đẹp.'
    }
    const thumbnail = getRandomImage()
    const tags = ['design', 'gallery', 'inspiration']

    return {
      title,
      slug: {
        en: `gallery-inspiration-${i + 1}`,
        vi: `bo-suu-tap-cam-hung-${i + 1}`
      },
      excerpt,
      content: {
        en: '<article class="prose lg:prose-xl"><p>Explore this gallery of stunning visuals curated for your inspiration.</p></article>',
        vi: '<article class="prose lg:prose-xl"><p>Khám phá bộ sưu tập hình ảnh tuyệt đẹp này được tuyển chọn để tạo cảm hứng cho bạn.</p></article>'
      },
      categories: ['gadgets'],
      tags,
      type: 'post',
      status: 'published',
      format: 'gallery',
      thumbnail,
      gallery: Array.from({ length: 4 }).map(() => ({ url: getRandomImage() })),
      views: getRandomInteger(200, 2500),
      display: { priority: 0, flags: [] },
      seo: {
        title,
        description: excerpt,
        keywords: {
          en: tags,
          vi: ['thiết kế', 'bộ sưu tập', 'truyền cảm hứng']
        },
        image: thumbnail,
        ogType: 'article',
        robots: 'index, follow'
      }
    }
  }),

  // Video Formats
  ...Array.from({ length: getRandomInteger(3, 6) }).map((_, i) => {
    const title = {
      en: `Video Tutorial ${i + 1}: Modern Tech Stack`,
      vi: `Video hướng dẫn ${i + 1}: Công nghệ hiện đại`
    }
    const excerpt = {
      en: 'Watch and learn about the latest developments in web technology.',
      vi: 'Xem và tìm hiểu về những phát triển mới nhất trong công nghệ web.'
    }
    const thumbnail = getRandomImage()
    const tags = ['video', 'learning', 'tech']

    return {
      title,
      slug: {
        en: `video-tutorial-${i + 1}`,
        vi: `video-huong-dan-${i + 1}`
      },
      excerpt,
      content: {
        en: '<article class="prose lg:prose-xl"><p>In this video, we deep dive into modern development practices.</p></article>',
        vi: '<article class="prose lg:prose-xl"><p>Trong video này, chúng ta sẽ đi sâu vào các thực hành phát triển hiện đại.</p></article>'
      },
      categories: ['tutorials'],
      tags,
      type: 'post',
      status: 'published',
      format: 'video',
      thumbnail,
      media: Array.from({ length: getRandomInteger(1, 3) }).map((_, idx) => {
        const url = getRandomVideo() || ''
        return {
          type: getMediaType(url, 'video'),
          url,
          title: `Video Tutorial ${i + 1} - Part ${idx + 1}`,
          excerpt: `A deep dive into the video tutorial series about modern web technologies - part ${idx + 1}.`
        }
      }),
      views: getRandomInteger(500, 5000),
      display: { priority: 0, flags: (i === 0) ? ['featured'] : [] },
      seo: {
        title,
        description: excerpt,
        keywords: {
          en: tags,
          vi: ['video', 'học tập', 'công nghệ']
        },
        image: thumbnail,
        ogType: 'article',
        robots: 'index, follow'
      }
    }
  }),

  // Audio Formats
  ...Array.from({ length: getRandomInteger(3, 6) }).map((_, i) => {
    const title = {
      en: `Tech Talk Podcast Episode ${i + 1}`,
      vi: `Podcast Tech Talk - Tập ${i + 1}`
    }
    const excerpt = {
      en: 'Listen to industry experts discussing the future of AI and Web.',
      vi: 'Nghe các chuyên gia trong ngành thảo luận về tương lai của AI và Web.'
    }
    const thumbnail = getRandomImage()
    const tags = ['audio', 'podcast', 'conversation']

    const numAudios = getRandomInteger(1, 3)
    const mediaItems = Array.from({ length: numAudios }).map((_, idx) => {
      const url = getRandomAudio() || ''
      return {
        type: getMediaType(url, 'audio'),
        url,
        title: `Podcast Episode ${i + 1} - Track ${idx + 1}`,
        excerpt: `Brief description for track ${idx + 1} of episode ${i + 1}. Discussion on modern web trends.`
      }
    })

    return {
      title,
      slug: {
        en: `audio-podcast-${i + 1}`,
        vi: `podcast-am-thanh-${i + 1}`
      },
      excerpt,
      content: {
        en: '<article class="prose lg:prose-xl"><p>Our latest podcast episode is now available for streaming.</p></article>',
        vi: '<article class="prose lg:prose-xl"><p>Tập podcast mới nhất của chúng tôi hiện đã sẵn sàng để phát trực tuyến.</p></article>'
      },
      categories: ['ai-trends'],
      tags,
      source: getRandomSource(),
      type: 'post',
      status: 'published',
      format: 'audio',
      thumbnail,
      media: mediaItems,
      views: getRandomInteger(100, 1500),
      display: { priority: 0, flags: [] },
      seo: {
        title,
        description: excerpt,
        keywords: {
          en: tags,
          vi: ['âm thanh', 'podcast', 'đối thoại']
        },
        image: thumbnail,
        ogType: 'article',
        robots: 'index, follow'
      }
    }
  }),

  // Quote Formats
  ...Array.from({ length: getRandomInteger(3, 6) }).map((_, i) => {
    const title = {
      en: `Daily Tech Inspiration ${i + 1}`,
      vi: `Cảm hứng công nghệ hàng ngày ${i + 1}`
    }
    const excerpt = {
      en: 'Powerful words from the leaders of the technology revolution.',
      vi: 'Những lời nói mạnh mẽ từ những người lãnh đạo cuộc cách mạng công nghệ.'
    }
    const thumbnail = getRandomImage()
    const tags = ['quote', 'inspiration', 'wisdom']

    const quote = getRandomQuote()
    return {
      title,
      slug: {
        en: `quote-post-${i + 1}`,
        vi: `bai-viet-trich-dan-${i + 1}`
      },
      excerpt,
      content: {
        en: '<article class="prose lg:prose-xl"><p>A meaningful quote that defines our approach to innovation.</p></article>',
        vi: '<article class="prose lg:prose-xl"><p>Một câu trích dẫn ý nghĩa xác định cách tiếp cận của chúng tôi đối với sự đổi mới.</p></article>'
      },
      categories: ['general-news'],
      tags,
      type: 'post',
      status: 'published',
      format: 'quote',
      quote: {
        text: {
          en: quote?.text || 'Standard Quote',
          vi: `"${quote?.text || 'Lời trích dẫn tiêu chuẩn'}" - Một góc nhìn mới về công nghệ.`
        },
        author: quote?.author || 'Anonymous'
      },
      thumbnail,
      views: getRandomInteger(300, 1000),
      display: { priority: 0, flags: [] },
      seo: {
        title,
        description: excerpt,
        keywords: {
          en: tags,
          vi: ['trích dẫn', 'truyền cảm hứng', 'trí tuệ']
        },
        image: thumbnail,
        ogType: 'article',
        robots: 'index, follow'
      }
    }
  }),

  // Link Formats
  ...Array.from({ length: getRandomInteger(3, 6) }).map((_, i) => {
    const title = {
      en: `External Resource ${i + 1}: Master Nuxt`,
      vi: `Tài nguyên bên ngoài ${i + 1}: Làm chủ Nuxt`
    }
    const excerpt = {
      en: 'Check out this external guide for building high-performance apps.',
      vi: 'Xem hướng dẫn bên ngoài này để xây dựng các ứng dụng hiệu suất cao.'
    }
    const thumbnail = getRandomImage()
    const tags = ['link', 'resource', 'external']

    return {
      title,
      slug: {
        en: `link-post-${i + 1}`,
        vi: `bai-viet-lien-ket-${i + 1}`
      },
      excerpt,
      content: {
        en: '<article class="prose lg:prose-xl"><p>Follow this link to explore the complete documentation.</p></article>',
        vi: '<article class="prose lg:prose-xl"><p>Theo liên kết này để khám phá tài liệu đầy đủ.</p></article>'
      },
      categories: ['tutorials'],
      tags,
      type: 'post',
      status: 'published',
      format: 'link',
      linkUrl: getRandomLink(),
      thumbnail,
      views: getRandomInteger(100, 800),
      display: { priority: 0, flags: [] },
      seo: {
        title,
        description: excerpt,
        keywords: {
          en: tags,
          vi: ['liên kết', 'tài nguyên', 'bên ngoài']
        },
        image: thumbnail,
        ogType: 'article',
        robots: 'index, follow'
      }
    }
  })
]

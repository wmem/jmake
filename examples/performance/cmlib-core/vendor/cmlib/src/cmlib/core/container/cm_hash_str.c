/**
 * \file cm_hash_str.c
 *
 * \brief Hash string interface.
 *
 * \internal
 * \par Modification history
 * - 1.00 2025-11-29 MeM : first create the file
 * \endinternal
 */

#include "stdarg.h"
#include "string.h"
#include "stdio.h"
#include "cm_hash_str.h"

//------------------------------------------------------------------------------
//jhash
//------------------------------------------------------------------------------
cm_static_inline uint32_t __get_unaligned_cpu32(const void* p)
{
    const uint8_t* bytes = p;
    return (uint32_t)bytes[0] | ((uint32_t)bytes[1] << 8) |
           ((uint32_t)bytes[2] << 16) | ((uint32_t)bytes[3] << 24);
}

cm_static_inline uint32_t rol32(uint32_t word, unsigned int shift)
{
    return (word << (shift & 31)) | (word >> ((-shift) & 31));
}

#define __jhash_mix(a, b, c) \
    { \
        a -= c; \
        a ^= rol32(c, 4); \
        c += b; \
        b -= a; \
        b ^= rol32(a, 6); \
        a += c; \
        c -= b; \
        c ^= rol32(b, 8); \
        b += a; \
        a -= c; \
        a ^= rol32(c, 16); \
        c += b; \
        b -= a; \
        b ^= rol32(a, 19); \
        a += c; \
        c -= b; \
        c ^= rol32(b, 4); \
        b += a; \
    }

#define __jhash_final(a, b, c) \
    { \
        c ^= b; \
        c -= rol32(b, 14); \
        a ^= c; \
        a -= rol32(c, 11); \
        b ^= a; \
        b -= rol32(a, 25); \
        c ^= b; \
        c -= rol32(b, 16); \
        a ^= c; \
        a -= rol32(c, 4); \
        b ^= a; \
        b -= rol32(a, 14); \
        c ^= b; \
        c -= rol32(b, 24); \
    }

static uint32_t __jhash(const void* key, uint32_t length, uint32_t initval)
{
#define JHASH_INITVAL 0xdeadbeef
    uint32_t       a, b, c;
    const uint8_t* k = key;

    /* Set up the internal state */
    a = b = c = JHASH_INITVAL + length + initval;

    /* All but the last block: affect some 32 bits of (a,b,c) */
    while (length > 12) {
        a += __get_unaligned_cpu32(k);
        b += __get_unaligned_cpu32(k + 4);
        c += __get_unaligned_cpu32(k + 8);
        __jhash_mix(a, b, c);
        length -= 12;
        k      += 12;
    }
    /* Last block: affect all 32 bits of (c) */
    switch (length) {
    case 12:
        c += (uint32_t)k[11] << 24;
        cm_fallthrough;
    case 11:
        c += (uint32_t)k[10] << 16;
        cm_fallthrough;
    case 10:
        c += (uint32_t)k[9] << 8;
        cm_fallthrough;
    case 9:
        c += k[8];
        cm_fallthrough;
    case 8:
        b += (uint32_t)k[7] << 24;
        cm_fallthrough;
    case 7:
        b += (uint32_t)k[6] << 16;
        cm_fallthrough;
    case 6:
        b += (uint32_t)k[5] << 8;
        cm_fallthrough;
    case 5:
        b += k[4];
        cm_fallthrough;
    case 4:
        a += (uint32_t)k[3] << 24;
        cm_fallthrough;
    case 3:
        a += (uint32_t)k[2] << 16;
        cm_fallthrough;
    case 2:
        a += (uint32_t)k[1] << 8;
        cm_fallthrough;
    case 1:
        a += k[0];
        __jhash_final(a, b, c);
        break;
    case 0: /* Nothing left to add */
        break;
    }

    return c;
}

//------------------------------------------------------------------------------
// implement
//------------------------------------------------------------------------------
typedef struct cm_hash_str_item {
    cm_hlist_node_t node;
    char*           key;
    void*           p_val;
    uint32_t        key_len;
} cm_hash_str_item_t;

static cm_hash_str_item_t*
__hash_item_find(cm_hash_str_t* p_hash, const char* key, uint32_t len)
{
    uint32_t            hash   = __jhash(key, len, 0);
    uint32_t            bucket = hash % p_hash->bucket;
    cm_hash_str_item_t* p_each = CM_NULL;
    cm_hlist_foreach(p_each,
                     &p_hash->p_bucket[bucket],
                     cm_hash_str_item_t,
                     node)
    {
        if (strcmp(p_each->key, key) == 0) {
            return p_each;
        }
    }
    return CM_NULL;
}

static void __hash_item_remove(cm_hash_str_t*        p_hash,
                               cm_hash_str_item_t*   p_item,
                               cm_hash_str_foreach_t pfn_foreach,
                               void*                 p_arg)
{
    cm_hlist_remove(&p_item->node);
    if (pfn_foreach) {
        pfn_foreach(p_item->key, p_item->p_val, p_arg);
    }
    cm_free(p_hash->p_malloc, p_item->key);
    cm_free(p_hash->p_malloc, p_item);
}

static void __hash_item_add(cm_hash_str_t* p_hash, cm_hash_str_item_t* p_item)
{
    uint32_t hash   = __jhash(p_item->key, p_item->key_len, 0);
    uint32_t bucket = hash % p_hash->bucket;
    cm_hlist_add(&p_hash->p_bucket[bucket], &p_item->node);
}

cm_hash_str_t*
cm_hash_str_new(uint32_t bucket, uint32_t key_max, cm_malloc_t* p_malloc)
{
    if (!bucket || !key_max || bucket > UINT32_MAX / sizeof(cm_hlist_head_t)) {
        return CM_NULL;
    }
    int            ret    = -1;
    cm_hash_str_t* p_hash = CM_NULL;

    do {
        p_hash = (cm_hash_str_t*)cm_malloc(p_malloc, sizeof(cm_hash_str_t));
        if (!p_hash) {
            break;
        }
        memset(p_hash, 0, sizeof(cm_hash_str_t));

        p_hash->key_max = key_max;
        p_hash->p_key   = (char*)cm_malloc(p_malloc, key_max);
        if (!p_hash->p_key) {
            break;
        }

        p_hash->bucket = bucket;
        p_hash->p_bucket =
            (cm_hlist_head_t*)cm_malloc(p_malloc,
                                        bucket * sizeof(cm_hlist_head_t));
        if (!p_hash->p_bucket) {
            break;
        }
        for (uint32_t i = 0; i < bucket; i++) {
            cm_hlist_head_init(&p_hash->p_bucket[i]);
        }

        p_hash->p_malloc = p_malloc;

        ret = 0;
    } while (0);

    if (ret != 0) {
        if (p_hash) {
            if (p_hash->p_key) {
                cm_free(p_malloc, p_hash->p_key);
                p_hash->p_key = CM_NULL;
            }
            if (p_hash->p_bucket) {
                cm_free(p_malloc, p_hash->p_bucket);
                p_hash->p_bucket = CM_NULL;
            }
            cm_free(p_malloc, p_hash);
            p_hash = CM_NULL;
        }
    }

    return p_hash;
}

void cm_hash_str_foreach(cm_hash_str_t*        p_hash,
                         cm_hash_str_foreach_t pfn_foreach,
                         void*                 p_arg)
{
    cm_hash_str_item_t* p_each = CM_NULL;
    for (uint32_t i = 0; i < p_hash->bucket; i++) {
        cm_hlist_foreach(p_each, &p_hash->p_bucket[i], cm_hash_str_item_t, node)
        {
            if (pfn_foreach) {
                pfn_foreach(p_each->key, p_each->p_val, p_arg);
            }
        }
    }
}

void cm_hash_str_clear(cm_hash_str_t*        p_hash,
                       cm_hash_str_foreach_t pfn_foreach,
                       void*                 p_arg)
{
    cm_hash_str_item_t* p_each = CM_NULL;
    for (uint32_t i = 0; i < p_hash->bucket; i++) {
        while (!cm_hlist_is_empty(&p_hash->p_bucket[i])) {
            p_each = cm_hlist_entry(p_hash->p_bucket[i].p_first,
                                    cm_hash_str_item_t,
                                    node);
            __hash_item_remove(p_hash, p_each, pfn_foreach, p_arg);
        }
    }
}

void cm_hash_str_free(cm_hash_str_t*        p_hash,
                      cm_hash_str_foreach_t pfn_foreach,
                      void*                 p_arg)
{
    cm_hash_str_clear(p_hash, pfn_foreach, p_arg);
    cm_free(p_hash->p_malloc, p_hash->p_key);
    cm_free(p_hash->p_malloc, p_hash->p_bucket);
    cm_free(p_hash->p_malloc, p_hash);
}

int cm_hash_str_set(cm_hash_str_t* p_hash,
                    void*          p_val,
                    void**         p_old,
                    const char*    fmt,
                    ...)
{
    va_list args;
    va_start(args, fmt);
    int ret = cm_hash_str_set_arg(p_hash, p_val, p_old, fmt, args);
    va_end(args);
    return ret;
}

int cm_hash_str_set_arg(cm_hash_str_t* p_hash,
                        void*          p_val,
                        void**         p_old,
                        const char*    fmt,
                        va_list        args)
{
    cm_hash_str_item_t* p_item = CM_NULL;

    int len = vsnprintf(p_hash->p_key, p_hash->key_max, fmt, args);
    if (len < 0 || (uint32_t)len >= p_hash->key_max) {
        return -1;
    }

    p_item = __hash_item_find(p_hash, p_hash->p_key, len);
    if (p_item) {
        if (p_old) {
            *p_old = p_item->p_val;
        }
        p_item->p_val = p_val;
        return 0;
    }

    p_item = (cm_hash_str_item_t*)cm_malloc(p_hash->p_malloc,
                                            sizeof(cm_hash_str_item_t));
    if (!p_item) {
        return -1;
    }

    p_item->key = cm_malloc(p_hash->p_malloc, len + 1);
    if (!p_item->key) {
        cm_free(p_hash->p_malloc, p_item);
        return -1;
    }

    memcpy(p_item->key, p_hash->p_key, len);
    p_item->key[len] = '\0';
    p_item->p_val    = p_val;
    p_item->key_len  = len;

    __hash_item_add(p_hash, p_item);

    return 0;
}

void* cm_hash_str_get(cm_hash_str_t* p_hash, const char* fmt, ...)
{
    va_list args;
    va_start(args, fmt);
    void* p_val = cm_hash_str_get_arg(p_hash, fmt, args);
    va_end(args);
    return p_val;
}

void* cm_hash_str_get_arg(cm_hash_str_t* p_hash, const char* fmt, va_list args)
{
    cm_hash_str_item_t* p_item = CM_NULL;

    int len = vsnprintf(p_hash->p_key, p_hash->key_max, fmt, args);
    if (len < 0 || (uint32_t)len >= p_hash->key_max) {
        return CM_NULL;
    }

    p_item = __hash_item_find(p_hash, p_hash->p_key, len);
    if (!p_item) {
        return CM_NULL;
    }

    return p_item->p_val;
}

void* cm_hash_str_remove(cm_hash_str_t* p_hash, const char* fmt, ...)
{
    va_list args;
    va_start(args, fmt);
    void* p_val = cm_hash_str_remove_arg(p_hash, fmt, args);
    va_end(args);
    return p_val;
}

void* cm_hash_str_remove_arg(cm_hash_str_t* p_hash,
                             const char*    fmt,
                             va_list        args)
{
    void*               p_val  = CM_NULL;
    cm_hash_str_item_t* p_item = CM_NULL;

    int len = vsnprintf(p_hash->p_key, p_hash->key_max, fmt, args);
    if (len < 0 || (uint32_t)len >= p_hash->key_max) {
        return CM_NULL;
    }

    p_item = __hash_item_find(p_hash, p_hash->p_key, len);
    if (!p_item) {
        return CM_NULL;
    }

    p_val = p_item->p_val;
    __hash_item_remove(p_hash, p_item, CM_NULL, CM_NULL);

    return p_val;
}

//end file

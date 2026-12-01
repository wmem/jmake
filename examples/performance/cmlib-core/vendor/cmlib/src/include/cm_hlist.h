/**
 * \file cm_hlist.h
 *
 * \brief Hash list interface.
 *
 * \internal
 * \par Modification history
 * - 1.00 2025-11-28 MeM : first create the file
 * \endinternal
 */

#ifndef __CM_HLIST_H_
#define __CM_HLIST_H_

#include "cm_def.h"
#include "cm_compiler.h"

/** \brief Node define */
typedef struct cm_hlist_node {
    struct cm_hlist_node*  p_next;
    struct cm_hlist_node** pp_prev_next;
} cm_hlist_node_t;

/** \brief Head define */
typedef struct cm_hlist_head {
    cm_hlist_node_t* p_first;
} cm_hlist_head_t;

#if defined(__cplusplus)
extern "C" {
#endif //__cplusplus

#define CM_HLIST_DEF(name) cm_hlist_head_t name = {.p_first = CM_NULL}

/**
 * \brief Initialize a hash list head
 * \param p_head : Hash list head
 * \return None
 */
cm_static_inline void cm_hlist_head_init(cm_hlist_head_t* p_head)
{
    p_head->p_first = CM_NULL;
}

/**
 * \brief Check if the hash list is empty
 * \param p_head : Hash list head
 * \return 1 if the hash list is empty, 0 otherwise
 */
cm_static_inline uint8_t cm_hlist_is_empty(cm_hlist_head_t* p_head)
{
    return !p_head->p_first;
}

/**
 * \brief Add a node into the hash list
 * \param p_head : Hash list head
 * \param p_node : Hash list node
 * \return None
 */
cm_static_inline void cm_hlist_add(cm_hlist_head_t* p_head,
                                   cm_hlist_node_t* p_node)
{
    cm_hlist_node_t* p_first = p_head->p_first;

    p_node->p_next = p_first;
    if (p_first) {
        p_first->pp_prev_next = &p_node->p_next;
    }

    p_head->p_first      = p_node;
    p_node->pp_prev_next = &p_head->p_first;
}

/**
 * \brief Remove a node from the hash list
 * \param p_node : Hash list node
 * \return None
 */
cm_static_inline void cm_hlist_remove(cm_hlist_node_t* p_node)
{
    cm_hlist_node_t*  p_next        = p_node->p_next;
    cm_hlist_node_t** pp_pprev_next = p_node->pp_prev_next;

    pp_pprev_next[0] = p_next;
    if (p_next) {
        p_next->pp_prev_next = pp_pprev_next;
    }

    p_node->p_next       = CM_NULL;
    p_node->pp_prev_next = CM_NULL;
}

/**
 * \brief Insert a node before the current node
 * \param p_cur : current node
 * \param p_add : node will be add
 * \return None
 */
cm_static_inline void cm_hlist_insert_before(cm_hlist_node_t* p_cur,
                                             cm_hlist_node_t* p_add)
{
    p_add->pp_prev_next = p_cur->pp_prev_next;
    p_add->p_next       = p_cur;

    p_cur->pp_prev_next    = &p_add->p_next;
    p_add->pp_prev_next[0] = p_add;
}

/**
 * \brief Insert a node after the current node
 * \param p_cur : current node
 * \param p_add : node will be add
 * \return None
 */
cm_static_inline void cm_hlist_insert_after(cm_hlist_node_t* p_cur,
                                            cm_hlist_node_t* p_add)
{
    p_add->p_next       = p_cur->p_next;
    p_cur->p_next       = p_add;
    p_add->pp_prev_next = &p_cur->p_next;
    if (p_add->p_next) {
        p_add->p_next->pp_prev_next = &p_add->p_next;
    }
}

/**
 * \brief Get the struct pointer from hlist node
 * \param p_node : Hash list node
 * \param type   : Type of structure
 * \param member : The name of node in structure
 * \return The struct pointer
 */
#define cm_hlist_entry(p_node, type, member) \
    ((type*)((unsigned long)(p_node) - (unsigned long)(&((type*)0)->member)))

/**
 * \brief Get the struct pointer from hlist node safely
 * \param p_node : Hash list node
 * \param type   : Type of structure
 * \param member : The name of node in structure
 * \return The struct pointer
 */
#define cm_hlist_entry_safe(p_node, type, member) \
    ((p_node) ? cm_hlist_entry(p_node, type, member) : CM_NULL)

/**
 * \brief Iterate over hash list of given type
 * \param p_each: The type* to use as a loop cursor.
 * \param p_head : The head of list.
 * \param type   : The type of structure
 * \param member : The name of the list_struct within the struct.
 * \return None
 */
#define cm_hlist_foreach(p_each, p_head, type, member) \
    for (p_each = cm_hlist_entry_safe((p_head)->p_first, type, member); \
         p_each; \
         p_each = cm_hlist_entry_safe(p_each->member.p_next, type, member))

#if defined(__cplusplus)
}
#endif //__cplusplus

#endif //__CM_HLIST_H_

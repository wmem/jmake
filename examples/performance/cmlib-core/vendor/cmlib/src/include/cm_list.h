/**
 * \file cm_list.h
 *
 * \brief List interface.
 *
 * \internal
 * \par Modification history
 * - 1.00 2024-01-24 MeM : first create the file
 * \endinternal
 */

#ifndef __CM_LIST_H_
#define __CM_LIST_H_

#include "stdint.h"
#include <stddef.h>
#include "cm_compiler.h"

/** \brief List node */
typedef struct cm_list {
    struct cm_list* next;
    struct cm_list* prev;
} cm_list_t;

#if defined(__cplusplus)
extern "C" {
#endif //__cplusplus

/** \brief Define a list */
#define CM_LIST_DEF(name) cm_list_t name = {&name, &name};

/**
 * \brief Get the struct for node
 * \param node   : List node
 * \param type   : Type of structure
 * \param member : The name of node in structure
 */
#define cm_list_entry(node, type, member) \
    ((type*)((char*)(node) - offsetof(type, member)))

/**
 * list_foreach - iterate over list of given type
 * \param p_each: The type* to use as a loop cursor.
 * \param head  : The head of list.
 * \param type  : The type of structure
 * \param member: The name of the list_struct within the struct.
 */
#define cm_list_foreach(p_each, p_head, type, member) \
    for (p_each = cm_list_entry((p_head)->next, type, member); \
         &p_each->member != (p_head); \
         p_each = cm_list_entry(p_each->member.next, type, member))

/**
 * \brief Initialize a list node
 * \param p_node : List node
 */
cm_static_inline void cm_list_init(cm_list_t* p_node)
{
    p_node->next = p_node->prev = p_node;
}

/**
 * \brief Insert a node after the head
 * \param p_head : Head to be inserted
 * \param p_node : New node to insert
 */
cm_static_inline void cm_list_insert_first(cm_list_t* p_head, cm_list_t* p_node)
{
    p_head->next->prev = p_node;
    p_node->next       = p_head->next;

    p_head->next = p_node;
    p_node->prev = p_head;
}

/**
 * \brief Insert a node at the tail of the list
 * \param p_head : Head of the list
 * \param p_node : New node to insert
 */
cm_static_inline void cm_list_insert_tail(cm_list_t* p_head, cm_list_t* p_node)
{
    p_head->prev->next = p_node;
    p_node->prev       = p_head->prev;

    p_head->prev = p_node;
    p_node->next = p_head;
}

/**
 * \brief get first node from list.
 * \param p_head the list to test.
 */
cm_static_inline cm_list_t* cm_list_first(cm_list_t* p_head)
{
    return p_head->next;
}

/**
 * \brief Remove node from list.
 * \param p_node : The node to remove from the list.
 */
cm_static_inline void cm_list_remove(cm_list_t* p_node)
{
    p_node->next->prev = p_node->prev;
    p_node->prev->next = p_node->next;
    p_node->next = p_node->prev = p_node;
}

/**
 * \brief Replace node
 * \param p_old  : The node to be replace
 * \param p_new  : The node to replace
 */
cm_static_inline void cm_list_replace(cm_list_t* p_old, cm_list_t* p_new)
{
    cm_list_insert_tail(p_old, p_new);
    cm_list_remove(p_old);
}

/**
 * \brief Check the list is empty
 * \param h : List head
 */
cm_static_inline int cm_list_isempty(cm_list_t* p_head)
{
    return p_head->next == p_head;
}

/**
 * \brief List compare callback
 * \param[in] p_node1 : List node1
 * \param[in] p_node2 : List node2
 * \retval < 0 : p_node1 < p_node2
 * \retval = 0 : p_node1 = p_node2
 * \retval > 0 : p_node1 > p_node2
 */
typedef int (*cm_list_comp_cb_t)(cm_list_t* p_node1, cm_list_t* p_node2);

/**
 * \brief Insert node to list from MIN to MAX
 * \param[in] p_head  : Pointer to the list head
 * \param[in] p_node  : Pointer to the node to be insert
 * \param[in] pfn_com : Callback to compare two node
 * \return None
 */
void cm_list_min_insert(cm_list_t*        p_head,
                        cm_list_t*        p_node,
                        cm_list_comp_cb_t pfn_com);

/**
 * \brief Insert node to list from MAX to MIN
 * \param[in] p_head  : Pointer to the list head
 * \param[in] p_node  : Pointer to the node to be insert
 * \param[in] pfn_com : Callback to compare two node
 * \return None
 */
void cm_list_max_insert(cm_list_t*        p_head,
                        cm_list_t*        p_node,
                        cm_list_comp_cb_t pfn_com);

/**
 * \brief List node find callback
 * \param[in] p_node  : List node
 * \param[in] p_arg   : Callback arg
 * \retval = 1 : p_node is find node
 * \retval = 0 : p_node1 is not find node
 */
typedef uint8_t (*cm_list_find_cb_t)(cm_list_t* p_node, void* p_arg);

/**
 * \brief Find node from list
 * \param[in] p_head    : Pointer to the list head
 * \param[in] pfn_find  : Pointer to the node to be insert
 * \param[in] p_arg     : Callback arg
 * \return !NULL, pointer to find node
 */
cm_list_t*
cm_list_find(cm_list_t* p_head, cm_list_find_cb_t pfn_find, void* p_arg);

/**
 * \brief Insert a node before the specified node
 * \param p_node : Node before which to insert
 * \param p_new  : New node to insert
 */
cm_static_inline void cm_list_insert_before(cm_list_t* p_node, cm_list_t* p_new)
{
    p_new->prev        = p_node->prev;
    p_new->next        = p_node;
    p_node->prev->next = p_new;
    p_node->prev       = p_new;
}

/**
 * \brief Insert a node after the specified node
 * \param p_node : Node after which to insert
 * \param p_new  : New node to insert
 */
cm_static_inline void cm_list_insert_after(cm_list_t* p_node, cm_list_t* p_new)
{
    p_new->prev        = p_node;
    p_new->next        = p_node->next;
    p_node->next->prev = p_new;
    p_node->next       = p_new;
}

#if defined(__cplusplus)
}
#endif //__cplusplus

#endif //__CM_LIST_H_

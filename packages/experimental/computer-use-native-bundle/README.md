---
description: "Carries the native CUA provider; selecting this bundle enables its tools and may require system permissions."
kind: "package-bundle"
---

# @deepseek-ai/dsh-computer-use-native-bundle

English | [中文](README.zh.md)

## Summary

This legacy bundle provides the native Cua Driver and requires system permissions. Desktop no longer ships it.

## Table of Contents

- [Use this package](#use-this-package)
- [Understand the implementation](#understand-the-implementation)
- [Further Exploration](#further-exploration)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)
- [Dev Note](#dev-note)

## Use this package

Use this bundle only in custom Profiles. Keep official Computer Use disabled while using it.

## Understand the implementation

[`cordis.patch.yml`](cordis.patch.yml) selects the provider. Declared dependencies carry its offline closure.

## Further Exploration

- [Provider](../computer-use-cua-driver-native/README.md)

## Model Experience

### Selected provider contributions

#### What the model sees

Selecting the bundle exposes the [native CUA provider](../computer-use-cua-driver-native/README.md#model-experience) tools named `cua_driver_native__<tool>` and its computer-use guidance.

#### Token effect

The selected provider owns its tool definitions, guidance, and results. Their tokens are added only while that provider is mounted or its calls contribute results.

#### KV Cache effect

Provider selection or removal changes the tool and guidance prefix. Keeping the same provider leaves that prefix stable; tool results append to history.

## Known Limitations and Deferred Work

- Native Computer Use requires supported platform resources and system permissions.
- Final offline installers need platform-specific packaging acceptance; unit tests do not substitute for it.

### Dev Note

This layer preserves the optional bundle installation boundary; it does not promote experimental providers to default product services.

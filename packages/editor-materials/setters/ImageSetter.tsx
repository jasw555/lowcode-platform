import { UploadOutlined } from "@ant-design/icons";
import { Alert, Button, Flex, Typography } from "antd";
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { InputSetter } from "./InputSetter";
import type { SetterControlProps } from "./types";

const MAX_IMAGE_SIZE = 2 * 1024 * 1024;

/**
 * 将本地图片读为 Data URL 写入物料属性，不向服务器上传文件。
 * 2MB 单文件限制控制 DSL 体积；总草稿仍受浏览器存储配额限制，由项目仓库报告失败。
 * 每次读取持有专属 FileReader，卸载先清空引用再 abort，迟到回调不能写入旧节点。
 */
export function ImageSetter({
  config,
  value,
  onChange,
  disabled = false,
}: SetterControlProps): React.JSX.Element {
  const inputRef = useRef<HTMLInputElement>(null);
  const readerRef = useRef<FileReader | null>(null);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => (): void => {
    const reader = readerRef.current;
    readerRef.current = null;
    reader?.abort();
  }, []);

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>): void => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (disabled || reading || file === undefined) {
      return;
    }
    if (!file.type.startsWith("image/")) {
      setError("请选择图片文件");
      return;
    }
    if (file.size === 0 || file.size > MAX_IMAGE_SIZE) {
      setError(file.size === 0 ? "图片文件为空，请重新选择" : "图片不能超过 2 MB");
      return;
    }

    const reader = new FileReader();
    readerRef.current = reader;
    setError(null);
    setReading(true);
    reader.onload = (): void => {
      if (readerRef.current !== reader) {
        return;
      }
      readerRef.current = null;
      setReading(false);
      if (typeof reader.result === "string") {
        onChange(reader.result);
      } else {
        setError("图片读取失败，请重新选择");
      }
    };
    reader.onerror = (): void => {
      if (readerRef.current !== reader) {
        return;
      }
      readerRef.current = null;
      setReading(false);
      setError("图片读取失败，请重新选择");
    };
    reader.readAsDataURL(file);
  };

  return (
    <Flex vertical gap={8}>
      <InputSetter
        config={config}
        value={value}
        disabled={disabled || reading}
        onChange={(nextValue): void => {
          setError(null);
          onChange(nextValue);
        }}
      />
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        aria-label={`${config.label}本地文件`}
        hidden
        disabled={disabled || reading}
        onChange={handleFileChange}
      />
      <Button
        block
        icon={<UploadOutlined aria-hidden />}
        disabled={disabled}
        loading={reading}
        onClick={(): void => inputRef.current?.click()}
      >
        上传本地图片
      </Button>
      <Typography.Text type="secondary">支持图片文件，单张不超过 2 MB</Typography.Text>
      {error !== null && <Alert message={error} showIcon type="error" />}
    </Flex>
  );
}
